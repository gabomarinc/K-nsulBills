import { Client } from '@neondatabase/serverless';
import { validateApiKey } from '../_auth.js';

function calculatePartnerFee(saleAmount, partner) {
  const gross = Math.max(0, Number(saleAmount) || 0);
  const pct = Number(partner.percentageRate) || 0;
  const fixed = Number(partner.fixedAmount) || 0;
  const threshold = Number(partner.thresholdAmount) || 0;

  let fee = 0;
  let ruleApplied = '';

  switch (partner.schemeType) {
    case 'PERCENTAGE':
      fee = (gross * pct) / 100;
      ruleApplied = `${pct}% variable`;
      break;
    case 'FIXED':
      fee = gross > 0 ? fixed : 0;
      ruleApplied = 'Cuota fija';
      break;
    case 'MIXED_ALWAYS':
      fee = gross > 0 ? fixed + (gross * pct) / 100 : 0;
      ruleApplied = `Fijo + ${pct}%`;
      break;
    case 'MIXED_THRESHOLD':
      if (gross >= threshold) {
        fee = (gross * pct) / 100;
        ruleApplied = `>= umbral (${pct}%)`;
      } else {
        fee = gross > 0 ? fixed : 0;
        ruleApplied = '< umbral (cuota fija)';
      }
      break;
    default:
      fee = (gross * pct) / 100;
      ruleApplied = `${pct}%`;
  }

  fee = Math.round(fee * 100) / 100;

  if (partner.flowType === 'INCOMING') {
    return {
      grossAmount: gross,
      partnerAmount: fee,
      netForBusiness: fee,
      flowType: 'INCOMING',
      ruleApplied,
    };
  }

  return {
    grossAmount: gross,
    partnerAmount: fee,
    netForBusiness: Math.max(0, Math.round((gross - fee) * 100) / 100),
    flowType: 'OUTGOING',
    ruleApplied,
  };
}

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
      CREATE TABLE IF NOT EXISTS partners (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        client_id TEXT,
        name TEXT NOT NULL,
        category TEXT,
        contact_name TEXT,
        email TEXT,
        phone TEXT,
        notes TEXT,
        status TEXT DEFAULT 'ACTIVE',
        color TEXT DEFAULT '#3b82f6',
        default_business_line_id TEXT,
        flow_type TEXT NOT NULL DEFAULT 'OUTGOING',
        scheme_type TEXT NOT NULL DEFAULT 'PERCENTAGE',
        percentage_rate NUMERIC,
        fixed_amount NUMERIC,
        threshold_amount NUMERIC,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await client.query(`ALTER TABLE partners ADD COLUMN IF NOT EXISTS client_id TEXT;`).catch(() => {});

    const userId = req.body?.userId || req.query.userId || auth.userId;

    const mapRow = (r) => ({
      id: r.id,
      clientId: r.client_id || undefined,
      name: r.name,
      category: r.category || undefined,
      contactName: r.contact_name || undefined,
      email: r.email || undefined,
      phone: r.phone || undefined,
      notes: r.notes || undefined,
      status: r.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      color: r.color || '#3b82f6',
      defaultBusinessLineId: r.default_business_line_id || undefined,
      flowType: r.flow_type === 'INCOMING' ? 'INCOMING' : 'OUTGOING',
      schemeType: r.scheme_type || 'PERCENTAGE',
      percentageRate: r.percentage_rate !== null && r.percentage_rate !== undefined ? parseFloat(r.percentage_rate) : undefined,
      fixedAmount: r.fixed_amount !== null && r.fixed_amount !== undefined ? parseFloat(r.fixed_amount) : undefined,
      thresholdAmount: r.threshold_amount !== null && r.threshold_amount !== undefined ? parseFloat(r.threshold_amount) : undefined,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
    });

    // --- GET /api/v1/partners ---
    if (req.method === 'GET') {
      const { id, status, flowType, search, clientId } = req.query;

      if (id) {
        const { rows } = await client.query(
          `SELECT * FROM partners WHERE id = $1 AND user_id = $2`,
          [id, userId]
        );
        await client.end();
        if (rows.length === 0) {
          return res.status(404).json({ success: false, error: 'Partner not found' });
        }
        return res.status(200).json({ success: true, data: mapRow(rows[0]) });
      }

      let queryStr = `SELECT * FROM partners WHERE user_id = $1`;
      const params = [userId];

      if (status) {
        params.push(String(status).toUpperCase());
        queryStr += ` AND status = $${params.length}`;
      }

      if (flowType) {
        params.push(String(flowType).toUpperCase());
        queryStr += ` AND flow_type = $${params.length}`;
      }

      if (clientId) {
        params.push(clientId);
        queryStr += ` AND client_id = $${params.length}`;
      }

      if (search) {
        params.push(`%${search}%`);
        queryStr += ` AND (name ILIKE $${params.length} OR category ILIKE $${params.length} OR contact_name ILIKE $${params.length})`;
      }

      queryStr += ` ORDER BY created_at DESC`;

      const { rows } = await client.query(queryStr, params);
      await client.end();

      const partners = rows.map(mapRow);
      return res.status(200).json({ success: true, count: partners.length, data: partners });
    }

    // --- POST /api/v1/partners ---
    if (req.method === 'POST') {
      const body = req.body || {};

      // Quick commission simulator via API (useful for Suite / AI agents)
      if (body.action === 'simulate') {
        const partnerId = body.id || body.partnerId || req.query.id;
        const amount = parseFloat(body.amount);
        if (!partnerId || Number.isNaN(amount)) {
          await client.end();
          return res.status(400).json({ success: false, error: 'id (partnerId) and numeric amount are required' });
        }
        const { rows } = await client.query(
          `SELECT * FROM partners WHERE id = $1 AND user_id = $2`,
          [partnerId, userId]
        );
        await client.end();
        if (rows.length === 0) {
          return res.status(404).json({ success: false, error: 'Partner not found' });
        }
        const partner = mapRow(rows[0]);
        return res.status(200).json({
          success: true,
          partner: { id: partner.id, name: partner.name },
          simulation: calculatePartnerFee(amount, partner),
        });
      }

      if (!body.name || !String(body.name).trim()) {
        await client.end();
        return res.status(400).json({ success: false, error: 'name is required' });
      }

      const id = body.id || `prt_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const clientIdVal = body.clientId || body.client_id || null;
      const name = String(body.name).trim();
      const category = body.category || null;
      const contactName = body.contactName || body.contact_name || null;
      const email = body.email || null;
      const phone = body.phone || null;
      const notes = body.notes || null;
      const status = body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const color = body.color || '#3b82f6';
      const defaultBusinessLineId = body.defaultBusinessLineId || body.default_business_line_id || null;
      const flowType = body.flowType === 'INCOMING' ? 'INCOMING' : 'OUTGOING';
      const validSchemes = ['PERCENTAGE', 'FIXED', 'MIXED_ALWAYS', 'MIXED_THRESHOLD'];
      const schemeType = validSchemes.includes(body.schemeType) ? body.schemeType : 'PERCENTAGE';
      const percentageRate = body.percentageRate !== undefined && body.percentageRate !== null && body.percentageRate !== ''
        ? parseFloat(body.percentageRate) : null;
      const fixedAmount = body.fixedAmount !== undefined && body.fixedAmount !== null && body.fixedAmount !== ''
        ? parseFloat(body.fixedAmount) : null;
      const thresholdAmount = body.thresholdAmount !== undefined && body.thresholdAmount !== null && body.thresholdAmount !== ''
        ? parseFloat(body.thresholdAmount) : null;

      await client.query(
        `INSERT INTO partners (
          id, user_id, client_id, name, category, contact_name, email, phone, notes, status, color,
          default_business_line_id, flow_type, scheme_type, percentage_rate, fixed_amount, threshold_amount, updated_at
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,NOW())
        ON CONFLICT (id) DO UPDATE SET
          client_id = EXCLUDED.client_id,
          name = EXCLUDED.name,
          category = EXCLUDED.category,
          contact_name = EXCLUDED.contact_name,
          email = EXCLUDED.email,
          phone = EXCLUDED.phone,
          notes = EXCLUDED.notes,
          status = EXCLUDED.status,
          color = EXCLUDED.color,
          default_business_line_id = EXCLUDED.default_business_line_id,
          flow_type = EXCLUDED.flow_type,
          scheme_type = EXCLUDED.scheme_type,
          percentage_rate = EXCLUDED.percentage_rate,
          fixed_amount = EXCLUDED.fixed_amount,
          threshold_amount = EXCLUDED.threshold_amount,
          updated_at = NOW();`,
        [
          id, userId, clientIdVal, name, category, contactName, email, phone, notes, status, color,
          defaultBusinessLineId, flowType, schemeType, percentageRate, fixedAmount, thresholdAmount,
        ]
      );

      await client.end();
      return res.status(201).json({
        success: true,
        message: 'Partner guardado',
        data: {
          id, clientId: clientIdVal || undefined, name, category: category || undefined, contactName: contactName || undefined,
          email: email || undefined, phone: phone || undefined, notes: notes || undefined,
          status, color, defaultBusinessLineId: defaultBusinessLineId || undefined,
          flowType, schemeType,
          percentageRate: percentageRate ?? undefined,
          fixedAmount: fixedAmount ?? undefined,
          thresholdAmount: thresholdAmount ?? undefined,
        },
      });
    }

    // --- PUT /api/v1/partners ---
    if (req.method === 'PUT') {
      const body = req.body || {};
      const id = body.id || req.query.id;
      if (!id) {
        await client.end();
        return res.status(400).json({ success: false, error: 'Partner id is required' });
      }

      const { rows } = await client.query(
        `SELECT * FROM partners WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      if (rows.length === 0) {
        await client.end();
        return res.status(404).json({ success: false, error: 'Partner not found' });
      }

      const cur = mapRow(rows[0]);
      const validSchemes = ['PERCENTAGE', 'FIXED', 'MIXED_ALWAYS', 'MIXED_THRESHOLD'];

      const updated = {
        clientId: body.clientId !== undefined ? (body.clientId || null) : (cur.clientId || null),
        name: body.name !== undefined ? String(body.name).trim() : cur.name,
        category: body.category !== undefined ? body.category : cur.category,
        contactName: body.contactName !== undefined ? body.contactName : cur.contactName,
        email: body.email !== undefined ? body.email : cur.email,
        phone: body.phone !== undefined ? body.phone : cur.phone,
        notes: body.notes !== undefined ? body.notes : cur.notes,
        status: body.status !== undefined ? (body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') : cur.status,
        color: body.color !== undefined ? body.color : cur.color,
        defaultBusinessLineId: body.defaultBusinessLineId !== undefined ? body.defaultBusinessLineId : cur.defaultBusinessLineId,
        flowType: body.flowType !== undefined ? (body.flowType === 'INCOMING' ? 'INCOMING' : 'OUTGOING') : cur.flowType,
        schemeType: body.schemeType !== undefined && validSchemes.includes(body.schemeType) ? body.schemeType : cur.schemeType,
        percentageRate: body.percentageRate !== undefined ? (body.percentageRate === null ? null : parseFloat(body.percentageRate)) : (cur.percentageRate ?? null),
        fixedAmount: body.fixedAmount !== undefined ? (body.fixedAmount === null ? null : parseFloat(body.fixedAmount)) : (cur.fixedAmount ?? null),
        thresholdAmount: body.thresholdAmount !== undefined ? (body.thresholdAmount === null ? null : parseFloat(body.thresholdAmount)) : (cur.thresholdAmount ?? null),
      };

      await client.query(
        `UPDATE partners SET
          client_id = $1, name = $2, category = $3, contact_name = $4, email = $5, phone = $6, notes = $7,
          status = $8, color = $9, default_business_line_id = $10, flow_type = $11, scheme_type = $12,
          percentage_rate = $13, fixed_amount = $14, threshold_amount = $15, updated_at = NOW()
         WHERE id = $16 AND user_id = $17`,
        [
          updated.clientId, updated.name, updated.category || null, updated.contactName || null, updated.email || null,
          updated.phone || null, updated.notes || null, updated.status, updated.color,
          updated.defaultBusinessLineId || null, updated.flowType, updated.schemeType,
          updated.percentageRate, updated.fixedAmount, updated.thresholdAmount,
          id, userId,
        ]
      );

      await client.end();
      return res.status(200).json({
        success: true,
        message: 'Partner actualizado',
        data: { id, ...updated },
      });
    }

    // --- DELETE /api/v1/partners ---
    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      if (!id) {
        await client.end();
        return res.status(400).json({ success: false, error: 'Partner id is required' });
      }

      await client.query(`DELETE FROM partners WHERE id = $1 AND user_id = $2`, [id, userId]);
      await client.end();
      return res.status(200).json({ success: true, message: `Partner ${id} eliminado` });
    }

    await client.end();
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  } catch (error) {
    console.error('API Partners Error:', error);
    try { await client.end(); } catch (e) {}
    return res.status(500).json({ success: false, error: 'Internal Server Error', details: error.message });
  }
}
