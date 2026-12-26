import { BusinessLine, CatalogItem, Invoice, Partner } from '../types';

/**
 * Safely formats a Date, ISO string, or timestamp into YYYY-MM-DD without throwing.
 */
export const toDateInputValue = (value?: string | Date | number | null): string => {
  if (!value) return new Date().toISOString().split('T')[0];
  if (typeof value === 'string') {
    return value.includes('T') ? value.split('T')[0] : value.slice(0, 10);
  }
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? new Date().toISOString().split('T')[0] : d.toISOString().split('T')[0];
};

/**
 * Returns the effective Date on which an invoice counts toward business goals,
 * or null if explicitly excluded from goals (excludeFromGoal === true).
 */
export const getInvoiceGoalDate = (invoice: Invoice): Date | null => {
  if (invoice.excludeFromGoal) return null;
  const raw: unknown = invoice.goalDate || invoice.date;
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const str = String(raw);
  const normalized = str.length === 10 ? `${str}T12:00:00` : str;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
};

export interface PartnerEconomics {
  grossAmount: number;
  partnerAmount: number; // Amount paid to partner (OUTGOING) or charged to partner (INCOMING)
  netForBusiness: number; // What stays as our net revenue from this sale
  flowType: 'INCOMING' | 'OUTGOING';
  ruleLabel: string;
}

export const PARTNER_COLORS = [
  '#27bea5',
  '#3b82f6',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#10b981',
  '#6366f1',
  '#f97316',
];

export const BUSINESS_LINE_COLORS = [
  '#27bea5',
  '#0ea5e9',
  '#6366f1',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
  '#8b5cf6',
  '#ef4444',
];

/**
 * Formats a concise human-readable summary of a partner's commercial terms.
 */
export const formatPartnerDealSummary = (partner: Partner, currencySymbol = '$'): string => {
  const pct = partner.percentageRate ?? 0;
  const fixed = partner.fixedAmount ?? 0;
  const threshold = partner.thresholdAmount ?? 0;
  const action = partner.flowType === 'INCOMING' ? 'Cobramos' : 'Pagamos';

  switch (partner.schemeType) {
    case 'PERCENTAGE':
      return `${action} ${pct}%`;
    case 'FIXED':
      return `${action} ${currencySymbol}${fixed.toLocaleString()} fijo`;
    case 'MIXED_ALWAYS':
      return `${action} ${currencySymbol}${fixed.toLocaleString()} + ${pct}%`;
    case 'MIXED_THRESHOLD':
      return `≥ ${currencySymbol}${threshold.toLocaleString()} → ${pct}% | < → ${currencySymbol}${fixed.toLocaleString()} fijo`;
    default:
      return `${action} ${pct}%`;
  }
};

/**
 * Calculates the economic impact of a single sale amount with a given partner.
 * - For OUTGOING (we pay the partner, e.g. marketing agency):
 *   grossAmount = invoice total, partnerAmount = payout, netForBusiness = grossAmount - partnerAmount
 * - For INCOMING (we charge the partner, e.g. 20% of real estate commission):
 *   If the invoice total already represents what we billed them OR the base commission:
 *   We treat the invoice total as the gross deal billed; for INCOMING, our net revenue is the full billed amount
 *   and we also compute the partner fee reference cleanly.
 *   Note: If the user enters the full property commission in the simulator, partnerAmount = calculated fee = netForBusiness.
 */
export const calculatePartnerEconomics = (
  saleAmount: number,
  partner: Partner,
  overrideAmount?: number
): PartnerEconomics => {
  const gross = Math.max(0, Number(saleAmount) || 0);
  const pct = Number(partner.percentageRate) || 0;
  const fixed = Number(partner.fixedAmount) || 0;
  const threshold = Number(partner.thresholdAmount) || 0;

  let calculatedFee = 0;
  let ruleLabel = '';

  if (overrideAmount !== undefined && overrideAmount !== null && !Number.isNaN(Number(overrideAmount))) {
    calculatedFee = Math.max(0, Number(overrideAmount));
    ruleLabel = 'Monto personalizado';
  } else {
    switch (partner.schemeType) {
      case 'PERCENTAGE':
        calculatedFee = (gross * pct) / 100;
        ruleLabel = `${pct}% variable`;
        break;
      case 'FIXED':
        calculatedFee = gross > 0 ? fixed : 0;
        ruleLabel = `Cuota fija`;
        break;
      case 'MIXED_ALWAYS':
        calculatedFee = gross > 0 ? fixed + (gross * pct) / 100 : 0;
        ruleLabel = `Fijo + ${pct}%`;
        break;
      case 'MIXED_THRESHOLD':
        if (gross >= threshold) {
          calculatedFee = (gross * pct) / 100;
          ruleLabel = `≥ umbral (${pct}%)`;
        } else {
          calculatedFee = gross > 0 ? fixed : 0;
          ruleLabel = `< umbral (cuota fija)`;
        }
        break;
    }
  }

  calculatedFee = Math.round(calculatedFee * 100) / 100;

  if (partner.flowType === 'INCOMING') {
    // We charge the partner (e.g., 20% of their commission).
    // On an invoice billed to the partner, the invoice total itself is our revenue,
    // while in simulation mode on the base deal, calculatedFee is our revenue.
    return {
      grossAmount: gross,
      partnerAmount: calculatedFee,
      netForBusiness: calculatedFee,
      flowType: 'INCOMING',
      ruleLabel,
    };
  }

  // OUTGOING: We pay the partner a commission/fee out of the gross sale.
  const netForBusiness = Math.max(0, Math.round((gross - calculatedFee) * 100) / 100);
  return {
    grossAmount: gross,
    partnerAmount: calculatedFee,
    netForBusiness,
    flowType: 'OUTGOING',
    ruleLabel,
  };
};

/**
 * For real invoices in the system:
 * - OUTGOING partner: invoice.total is what we billed the end-client, partner receives partnerAmount, we keep (total - partnerAmount).
 * - INCOMING partner: invoice.total is what we billed the partner directly (already our 20% fee), so our net revenue is invoice.total.
 */
export const calculateInvoicePartnerImpact = (
  invoice: Invoice,
  partner: Partner
): { gross: number; partnerPayout: number; netRevenue: number; ruleLabel: string } => {
  const gross = Number(invoice.total) || 0;
  if (partner.flowType === 'INCOMING') {
    return {
      gross,
      partnerPayout: 0,
      netRevenue: gross,
      ruleLabel: formatPartnerDealSummary(partner),
    };
  }
  const econ = calculatePartnerEconomics(gross, partner, invoice.partnerCommissionOverride);
  return {
    gross,
    partnerPayout: econ.partnerAmount,
    netRevenue: econ.netForBusiness,
    ruleLabel: econ.ruleLabel,
  };
};

export interface BusinessLineStat {
  id: string;
  name: string;
  color: string;
  grossRevenue: number;
  netRevenue: number;
  invoiceCount: number;
  sharePercent: number;
  avgTicket: number;
  monthlyGoal?: number;
}

export interface PartnerStat {
  id: string;
  name: string;
  category: string;
  color: string;
  flowType: 'INCOMING' | 'OUTGOING';
  dealSummary: string;
  grossVolume: number;
  partnerPayout: number;
  netRevenue: number;
  invoiceCount: number;
  sharePercent: number;
  avgTicket: number;
}

export interface SalesChannelAnalytics {
  totalGross: number;
  totalNet: number;
  totalPartnerPayouts: number;
  totalInvoices: number;
  directGross: number;
  directNet: number;
  directCount: number;
  partnerGross: number;
  partnerNet: number;
  partnerCount: number;
  partnerSharePercent: number;
  directSharePercent: number;
  byBusinessLine: BusinessLineStat[];
  byPartner: PartnerStat[];
  topBusinessLine: BusinessLineStat | null;
  topPartner: PartnerStat | null;
}

/**
 * Resolves the business line ID for an invoice:
 * 1. Explicit invoice.businessLineId
 * 2. First item's businessLineId
 * 3. Matching catalog item by description/name
 * 4. Linked partner's defaultBusinessLineId
 */
export const resolveInvoiceBusinessLineId = (
  invoice: Invoice,
  catalogItems: CatalogItem[],
  partners: Partner[]
): string | undefined => {
  if (invoice.businessLineId) return invoice.businessLineId;

  if (invoice.items && invoice.items.length > 0) {
    for (const item of invoice.items) {
      if (item.businessLineId) return item.businessLineId;
      if (item.catalogItemId) {
        const cat = catalogItems.find((c) => c.id === item.catalogItemId);
        if (cat?.businessLineId) return cat.businessLineId;
      }
      const catByName = catalogItems.find(
        (c) => c.name.trim().toLowerCase() === item.description.trim().toLowerCase()
      );
      if (catByName?.businessLineId) return catByName.businessLineId;
    }
  }

  if (invoice.partnerId) {
    const partner = partners.find((p) => p.id === invoice.partnerId);
    if (partner?.defaultBusinessLineId) return partner.defaultBusinessLineId;
  }

  return undefined;
};

/**
 * Aggregates revenue by Business Line and by Partner across a set of sales invoices.
 */
export const computeSalesChannelAnalytics = (
  invoices: Invoice[],
  businessLines: BusinessLine[],
  partners: Partner[],
  catalogItems: CatalogItem[] = [],
  currencySymbol = '$'
): SalesChannelAnalytics => {
  // Only consider actual Invoices (exclude Quotes, Expenses, Rejected, Incobrable)
  const validSales = invoices.filter(
    (inv) =>
      inv.type === 'Invoice' &&
      inv.status !== 'Rechazada' &&
      inv.status !== 'Incobrable' &&
      inv.status !== 'Borrador'
  );

  const lineMap = new Map<string, BusinessLineStat>();
  businessLines.forEach((bl) => {
    lineMap.set(bl.id, {
      id: bl.id,
      name: bl.name,
      color: bl.color || '#27bea5',
      grossRevenue: 0,
      netRevenue: 0,
      invoiceCount: 0,
      sharePercent: 0,
      avgTicket: 0,
      monthlyGoal: bl.monthlyGoal,
    });
  });

  const unassignedLine: BusinessLineStat = {
    id: '__UNASSIGNED__',
    name: 'Sin Línea Asignada',
    color: '#94a3b8',
    grossRevenue: 0,
    netRevenue: 0,
    invoiceCount: 0,
    sharePercent: 0,
    avgTicket: 0,
  };

  const partnerMap = new Map<string, PartnerStat>();
  partners.forEach((p) => {
    partnerMap.set(p.id, {
      id: p.id,
      name: p.name,
      category: p.category || 'Partner',
      color: p.color || '#3b82f6',
      flowType: p.flowType,
      dealSummary: formatPartnerDealSummary(p, currencySymbol),
      grossVolume: 0,
      partnerPayout: 0,
      netRevenue: 0,
      invoiceCount: 0,
      sharePercent: 0,
      avgTicket: 0,
    });
  });

  let totalGross = 0;
  let totalNet = 0;
  let totalPartnerPayouts = 0;
  let directGross = 0;
  let directNet = 0;
  let directCount = 0;
  let partnerGross = 0;
  let partnerNet = 0;
  let partnerCount = 0;

  validSales.forEach((inv) => {
    const gross = Number(inv.total) || 0;
    const partner = inv.partnerId ? partners.find((p) => p.id === inv.partnerId) : undefined;

    let invNet = gross;
    let invPayout = 0;

    if (partner) {
      const impact = calculateInvoicePartnerImpact(inv, partner);
      invNet = impact.netRevenue;
      invPayout = impact.partnerPayout;

      partnerGross += gross;
      partnerNet += invNet;
      partnerCount += 1;

      const pStat = partnerMap.get(partner.id);
      if (pStat) {
        pStat.grossVolume += gross;
        pStat.partnerPayout += invPayout;
        pStat.netRevenue += invNet;
        pStat.invoiceCount += 1;
      }
    } else {
      directGross += gross;
      directNet += gross;
      directCount += 1;
    }

    totalGross += gross;
    totalNet += invNet;
    totalPartnerPayouts += invPayout;

    // Business Line attribution
    const lineId = resolveInvoiceBusinessLineId(inv, catalogItems, partners);
    const targetLine = lineId && lineMap.has(lineId) ? lineMap.get(lineId)! : unassignedLine;
    targetLine.grossRevenue += gross;
    targetLine.netRevenue += invNet;
    targetLine.invoiceCount += 1;
  });

  const byBusinessLine: BusinessLineStat[] = Array.from(lineMap.values());
  if (unassignedLine.invoiceCount > 0) {
    byBusinessLine.push(unassignedLine);
  }

  byBusinessLine.forEach((bl) => {
    bl.sharePercent = totalNet > 0 ? Math.round((bl.netRevenue / totalNet) * 1000) / 10 : 0;
    bl.avgTicket = bl.invoiceCount > 0 ? bl.grossRevenue / bl.invoiceCount : 0;
  });
  byBusinessLine.sort((a, b) => b.netRevenue - a.netRevenue);

  const byPartner: PartnerStat[] = Array.from(partnerMap.values());
  byPartner.forEach((p) => {
    p.sharePercent = totalNet > 0 ? Math.round((p.netRevenue / totalNet) * 1000) / 10 : 0;
    p.avgTicket = p.invoiceCount > 0 ? p.grossVolume / p.invoiceCount : 0;
  });
  byPartner.sort((a, b) => b.netRevenue - a.netRevenue);

  const topBusinessLine = byBusinessLine.find((l) => l.id !== '__UNASSIGNED__' && l.netRevenue > 0) || byBusinessLine[0] || null;
  const topPartner = byPartner.find((p) => p.netRevenue > 0) || null;

  return {
    totalGross,
    totalNet,
    totalPartnerPayouts,
    totalInvoices: validSales.length,
    directGross,
    directNet,
    directCount,
    partnerGross,
    partnerNet,
    partnerCount,
    partnerSharePercent: totalNet > 0 ? Math.round((partnerNet / totalNet) * 1000) / 10 : 0,
    directSharePercent: totalNet > 0 ? Math.round((directNet / totalNet) * 1000) / 10 : 0,
    byBusinessLine,
    byPartner,
    topBusinessLine: topBusinessLine && topBusinessLine.netRevenue > 0 ? topBusinessLine : null,
    topPartner,
  };
};
