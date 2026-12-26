import { Client } from '@neondatabase/serverless';
import { validateApiKey } from '../_auth.js';

function calcPartnerImpact(invoice, partner) {
  const gross = Number(invoice.total) || 0;
  if (partner.flowType === 'INCOMING') {
    return { gross, partnerPayout: 0, netRevenue: gross };
  }

  let payout = 0;
  if (invoice.partnerCommissionOverride !== undefined && invoice.partnerCommissionOverride !== null) {
    payout = Math.max(0, Number(invoice.partnerCommissionOverride) || 0);
  } else {
    const pct = Number(partner.percentageRate) || 0;
    const fixed = Number(partner.fixedAmount) || 0;
    const threshold = Number(partner.thresholdAmount) || 0;
    switch (partner.schemeType) {
      case 'PERCENTAGE':
        payout = (gross * pct) / 100;
        break;
      case 'FIXED':
        payout = gross > 0 ? fixed : 0;
        break;
      case 'MIXED_ALWAYS':
        payout = gross > 0 ? fixed + (gross * pct) / 100 : 0;
        break;
      case 'MIXED_THRESHOLD':
        payout = gross >= threshold ? (gross * pct) / 100 : (gross > 0 ? fixed : 0);
        break;
      default:
        payout = (gross * pct) / 100;
    }
  }
  payout = Math.round(payout * 100) / 100;
  return {
    gross,
    partnerPayout: payout,
    netRevenue: Math.max(0, Math.round((gross - payout) * 100) / 100),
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
    const userId = req.body?.userId || req.query.userId || auth.userId;

    // --- PUT / POST /api/v1/sales-channels (Toggle module or update goalConfig via API) ---
    if (req.method === 'PUT' || req.method === 'POST') {
      const body = req.body || {};
      if (body.salesChannelsEnabled === undefined && body.goalConfig === undefined) {
        await client.end();
        return res.status(400).json({ success: false, error: 'salesChannelsEnabled or goalConfig is required' });
      }

      const userRes = await client.query(`SELECT profile_data FROM users WHERE id = $1`, [userId]);
      if (userRes.rows.length === 0) {
        await client.end();
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      const profileData = userRes.rows[0].profile_data || {};
      const enabled = body.salesChannelsEnabled !== undefined
        ? Boolean(body.salesChannelsEnabled)
        : Boolean(profileData.businessModules?.salesChannelsEnabled);

      const updatedProfileData = {
        ...profileData,
        businessModules: {
          ...(profileData.businessModules || {}),
          salesChannelsEnabled: enabled,
          salesChannelsActivatedAt: enabled
            ? (profileData.businessModules?.salesChannelsActivatedAt || new Date().toISOString())
            : profileData.businessModules?.salesChannelsActivatedAt,
        },
        ...(body.goalConfig !== undefined ? {
          goalConfig: {
            ...body.goalConfig,
            updatedAt: new Date().toISOString(),
          }
        } : {}),
      };

      await client.query(`UPDATE users SET profile_data = $1 WHERE id = $2`, [JSON.stringify(updatedProfileData), userId]);

      if (body.salesChannelsEnabled === true) {
        await client.query(`
          CREATE TABLE IF NOT EXISTS business_lines (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            color TEXT DEFAULT '#27bea5',
            monthly_goal NUMERIC,
            is_active BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT NOW(),
            updated_at TIMESTAMP DEFAULT NOW()
          );
          CREATE TABLE IF NOT EXISTS partners (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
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
        await client.query(`ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS business_line_id TEXT;`).catch(() => {});
      }

      await client.end();
      return res.status(200).json({
        success: true,
        message: 'Configuración actualizada correctamente',
        data: {
          businessModules: updatedProfileData.businessModules,
          goalConfig: updatedProfileData.goalConfig || null,
        },
      });
    }

    // --- GET /api/v1/sales-channels ---
    if (req.method === 'GET') {
      const { period = 'ALL', startDate, endDate } = req.query;

      const [userRes, linesRes, partnersRes, catalogRes, invoicesRes] = await Promise.all([
        client.query(`SELECT profile_data FROM users WHERE id = $1`, [userId]).catch(() => ({ rows: [] })),
        client.query(`SELECT * FROM business_lines WHERE user_id = $1 ORDER BY created_at ASC`, [userId]).catch(() => ({ rows: [] })),
        client.query(`SELECT * FROM partners WHERE user_id = $1 ORDER BY created_at DESC`, [userId]).catch(() => ({ rows: [] })),
        client.query(`SELECT id, name, business_line_id FROM catalog_items WHERE user_id = $1`, [userId]).catch(() => ({ rows: [] })),
        client.query(`SELECT * FROM invoices WHERE user_id = $1 OR data->>'userId' = $1`, [userId]).catch(() => ({ rows: [] })),
      ]);

      await client.end();

      const salesChannelsEnabled = Boolean(userRes.rows[0]?.profile_data?.businessModules?.salesChannelsEnabled);
      const goalConfig = userRes.rows[0]?.profile_data?.goalConfig || null;

      const businessLines = linesRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color || '#27bea5',
        monthlyGoal: r.monthly_goal !== null && r.monthly_goal !== undefined ? parseFloat(r.monthly_goal) : undefined,
      }));

      const partners = partnersRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category || 'Partner',
        color: r.color || '#3b82f6',
        defaultBusinessLineId: r.default_business_line_id || undefined,
        flowType: r.flow_type === 'INCOMING' ? 'INCOMING' : 'OUTGOING',
        schemeType: r.scheme_type || 'PERCENTAGE',
        percentageRate: r.percentage_rate !== null && r.percentage_rate !== undefined ? parseFloat(r.percentage_rate) : 0,
        fixedAmount: r.fixed_amount !== null && r.fixed_amount !== undefined ? parseFloat(r.fixed_amount) : 0,
        thresholdAmount: r.threshold_amount !== null && r.threshold_amount !== undefined ? parseFloat(r.threshold_amount) : 0,
      }));

      const catalogItems = catalogRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        businessLineId: r.business_line_id || undefined,
      }));

      const now = new Date();
      const allInvoices = invoicesRes.rows
        .map((r) => r.data || r)
        .filter((inv) => {
          if (inv.type !== 'Invoice') return false;
          if (['Rechazada', 'Incobrable', 'Borrador'].includes(inv.status)) return false;
          const d = new Date(inv.date);
          if (Number.isNaN(d.getTime())) return false;
          if (startDate && d < new Date(startDate)) return false;
          if (endDate && d > new Date(endDate + 'T23:59:59')) return false;
          if (!startDate && !endDate) {
            if (period === 'MONTH') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            if (period === 'YEAR') return d.getFullYear() === now.getFullYear();
          }
          return true;
        });

      const lineMap = new Map();
      businessLines.forEach((bl) => {
        lineMap.set(bl.id, { ...bl, grossRevenue: 0, netRevenue: 0, invoiceCount: 0, sharePercent: 0 });
      });
      const unassigned = { id: '__UNASSIGNED__', name: 'Sin Línea Asignada', color: '#94a3b8', grossRevenue: 0, netRevenue: 0, invoiceCount: 0, sharePercent: 0 };

      const partnerMap = new Map();
      partners.forEach((p) => {
        partnerMap.set(p.id, {
          id: p.id, name: p.name, category: p.category, color: p.color,
          flowType: p.flowType, schemeType: p.schemeType,
          grossVolume: 0, partnerPayout: 0, netRevenue: 0, invoiceCount: 0, sharePercent: 0,
        });
      });

      let totalGross = 0;
      let totalNet = 0;
      let totalPartnerPayouts = 0;
      let directNet = 0;
      let partnerNet = 0;

      allInvoices.forEach((inv) => {
        const gross = Number(inv.total) || 0;
        const partner = inv.partnerId ? partners.find((p) => p.id === inv.partnerId) : null;
        let invNet = gross;
        let invPayout = 0;

        if (partner) {
          const impact = calcPartnerImpact(inv, partner);
          invNet = impact.netRevenue;
          invPayout = impact.partnerPayout;
          partnerNet += invNet;
          const ps = partnerMap.get(partner.id);
          if (ps) {
            ps.grossVolume += gross;
            ps.partnerPayout += invPayout;
            ps.netRevenue += invNet;
            ps.invoiceCount += 1;
          }
        } else {
          directNet += gross;
        }

        totalGross += gross;
        totalNet += invNet;
        totalPartnerPayouts += invPayout;

        let lineId = inv.businessLineId;
        if (!lineId && Array.isArray(inv.items)) {
          for (const item of inv.items) {
            if (item.businessLineId) { lineId = item.businessLineId; break; }
            const cat = catalogItems.find((c) => c.id === item.catalogItemId || c.name.toLowerCase() === String(item.description || '').toLowerCase());
            if (cat?.businessLineId) { lineId = cat.businessLineId; break; }
          }
        }
        if (!lineId && partner?.defaultBusinessLineId) lineId = partner.defaultBusinessLineId;

        const target = lineId && lineMap.has(lineId) ? lineMap.get(lineId) : unassigned;
        target.grossRevenue += gross;
        target.netRevenue += invNet;
        target.invoiceCount += 1;
      });

      const byBusinessLine = Array.from(lineMap.values());
      if (unassigned.invoiceCount > 0) byBusinessLine.push(unassigned);
      byBusinessLine.forEach((l) => {
        l.sharePercent = totalNet > 0 ? Math.round((l.netRevenue / totalNet) * 1000) / 10 : 0;
      });
      byBusinessLine.sort((a, b) => b.netRevenue - a.netRevenue);

      const byPartner = Array.from(partnerMap.values());
      byPartner.forEach((p) => {
        p.sharePercent = totalNet > 0 ? Math.round((p.netRevenue / totalNet) * 1000) / 10 : 0;
      });
      byPartner.sort((a, b) => b.netRevenue - a.netRevenue);

      return res.status(200).json({
        success: true,
        data: {
          salesChannelsEnabled,
          goalConfig,
          period,
          totals: {
            totalGross,
            totalNet,
            totalPartnerPayouts,
            totalInvoices: allInvoices.length,
            directNet,
            partnerNet,
            directSharePercent: totalNet > 0 ? Math.round((directNet / totalNet) * 1000) / 10 : 0,
            partnerSharePercent: totalNet > 0 ? Math.round((partnerNet / totalNet) * 1000) / 10 : 0,
          },
          byBusinessLine,
          byPartner,
        },
      });
    }

    await client.end();
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  } catch (error) {
    console.error('API Sales Channels Error:', error);
    try { await client.end(); } catch (e) {}
    return res.status(500).json({ success: false, error: 'Internal Server Error', details: error.message });
  }
}
