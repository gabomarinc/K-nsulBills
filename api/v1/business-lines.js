import { Client } from '@neondatabase/serverless';
import { validateApiKey } from '../_auth.js';

export default async function handler(req, res) {
  const auth = await validateApiKey(req, res);
  if (!auth) return;

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    return res.status(500).json({ success: false, error: 'Database connection string (DATABASE_URL) missing' });
  }

  const client = new Client(dbUrl);

  try {
    await client.connect();

    await client.query(`
      CREATE TABLE IF NOT EXISTS business_lines (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        importance TEXT,
        color TEXT DEFAULT '#27bea5',
        monthly_goal NUMERIC,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    await client.query(`ALTER TABLE business_lines ADD COLUMN IF NOT EXISTS importance TEXT;`).catch(() => {});

    const userId = req.body?.userId || req.query.userId || auth.userId;

    const mapRow = (r) => ({
      id: r.id,
      name: r.name,
      description: r.description || undefined,
      importance: r.importance || undefined,
      color: r.color || '#27bea5',
      monthlyGoal: r.monthly_goal !== null && r.monthly_goal !== undefined ? parseFloat(r.monthly_goal) : undefined,
      isActive: r.is_active !== false,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
    });

    // --- GET /api/v1/business-lines ---
    if (req.method === 'GET') {
      const { id, search, includeItems } = req.query;

      if (id) {
        const { rows } = await client.query(
          `SELECT * FROM business_lines WHERE id = $1 AND user_id = $2`,
          [id, userId]
        );
        if (rows.length === 0) {
          await client.end();
          return res.status(404).json({ success: false, error: 'Business line not found' });
        }
        const line = mapRow(rows[0]);
        if (includeItems === 'true') {
          const itemsRes = await client.query(
            `SELECT * FROM catalog_items WHERE user_id = $1 AND business_line_id = $2 ORDER BY created_at DESC`,
            [userId, id]
          ).catch(() => ({ rows: [] }));
          line.items = itemsRes.rows.map((it) => ({
            id: it.id,
            name: it.name,
            price: parseFloat(it.price),
            cost: it.cost ? parseFloat(it.cost) : undefined,
            description: it.description,
            isRecurring: it.is_recurring,
            sku: it.sku,
            businessLineId: it.business_line_id,
          }));
        }
        await client.end();
        return res.status(200).json({ success: true, data: line });
      }

      let queryStr = `SELECT * FROM business_lines WHERE user_id = $1`;
      const params = [userId];

      if (search) {
        params.push(`%${search}%`);
        queryStr += ` AND (name ILIKE $${params.length} OR description ILIKE $${params.length})`;
      }

      queryStr += ` ORDER BY created_at ASC`;

      const { rows } = await client.query(queryStr, params);
      const lines = rows.map(mapRow);

      if (includeItems === 'true' && lines.length > 0) {
        const itemsRes = await client.query(
          `SELECT * FROM catalog_items WHERE user_id = $1 AND business_line_id IS NOT NULL`,
          [userId]
        ).catch(() => ({ rows: [] }));
        lines.forEach((line) => {
          line.items = itemsRes.rows
            .filter((it) => it.business_line_id === line.id)
            .map((it) => ({
              id: it.id,
              name: it.name,
              price: parseFloat(it.price),
              cost: it.cost ? parseFloat(it.cost) : undefined,
              description: it.description,
              isRecurring: it.is_recurring,
              sku: it.sku,
              businessLineId: it.business_line_id,
            }));
        });
      }

      await client.end();
      return res.status(200).json({ success: true, count: lines.length, data: lines });
    }

    // --- POST /api/v1/business-lines ---
    if (req.method === 'POST') {
      const body = req.body || {};
      if (!body.name || !String(body.name).trim()) {
        await client.end();
        return res.status(400).json({ success: false, error: 'name is required' });
      }

      const id = body.id || `bl_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const name = String(body.name).trim();
      const description = body.description || null;
      const validImportance = ['CORE', 'HIGH', 'MEDIUM', 'LOW'];
      const importance = validImportance.includes(body.importance) ? body.importance : null;
      const color = body.color || '#27bea5';
      const monthlyGoal = body.monthlyGoal !== undefined && body.monthlyGoal !== null && body.monthlyGoal !== ''
        ? parseFloat(body.monthlyGoal)
        : null;
      const isActive = body.isActive !== false;

      await client.query(
        `INSERT INTO business_lines (id, user_id, name, description, importance, color, monthly_goal, is_active, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           importance = EXCLUDED.importance,
           color = EXCLUDED.color,
           monthly_goal = EXCLUDED.monthly_goal,
           is_active = EXCLUDED.is_active,
           updated_at = NOW();`,
        [id, userId, name, description, importance, color, monthlyGoal, isActive]
      );

      await client.end();
      return res.status(201).json({
        success: true,
        message: 'Línea de negocio guardada',
        data: { id, name, description: description || undefined, importance: importance || undefined, color, monthlyGoal: monthlyGoal ?? undefined, isActive },
      });
    }

    // --- PUT /api/v1/business-lines ---
    if (req.method === 'PUT') {
      const body = req.body || {};
      const id = body.id || req.query.id;
      if (!id) {
        await client.end();
        return res.status(400).json({ success: false, error: 'Business line id is required' });
      }

      const { rows } = await client.query(
        `SELECT * FROM business_lines WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      if (rows.length === 0) {
        await client.end();
        return res.status(404).json({ success: false, error: 'Business line not found' });
      }

      const existing = rows[0];
      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      const description = body.description !== undefined ? body.description : existing.description;
      const validImportance = ['CORE', 'HIGH', 'MEDIUM', 'LOW'];
      const importance = body.importance !== undefined
        ? (validImportance.includes(body.importance) ? body.importance : null)
        : existing.importance;
      const color = body.color !== undefined ? body.color : existing.color;
      const monthlyGoal = body.monthlyGoal !== undefined
        ? (body.monthlyGoal === null || body.monthlyGoal === '' ? null : parseFloat(body.monthlyGoal))
        : existing.monthly_goal;
      const isActive = body.isActive !== undefined ? Boolean(body.isActive) : existing.is_active;

      await client.query(
        `UPDATE business_lines
         SET name = $1, description = $2, importance = $3, color = $4, monthly_goal = $5, is_active = $6, updated_at = NOW()
         WHERE id = $7 AND user_id = $8`,
        [name, description, importance, color, monthlyGoal, isActive, id, userId]
      );

      await client.end();
      return res.status(200).json({
        success: true,
        message: 'Línea de negocio actualizada',
        data: { id, name, description: description || undefined, importance: importance || undefined, color, monthlyGoal: monthlyGoal !== null ? parseFloat(monthlyGoal) : undefined, isActive },
      });
    }

    // --- DELETE /api/v1/business-lines ---
    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      if (!id) {
        await client.end();
        return res.status(400).json({ success: false, error: 'Business line id is required' });
      }

      await client.query(
        `UPDATE catalog_items SET business_line_id = NULL WHERE business_line_id = $1 AND user_id = $2`,
        [id, userId]
      ).catch(() => {});

      await client.query(
        `DELETE FROM business_lines WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );

      await client.end();
      return res.status(200).json({ success: true, message: `Línea de negocio ${id} eliminada` });
    }

    await client.end();
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  } catch (error) {
    console.error('API Business Lines Error:', error);
    try { await client.end(); } catch (e) {}
    return res.status(500).json({ success: false, error: 'Internal Server Error', details: error.message });
  }
}
