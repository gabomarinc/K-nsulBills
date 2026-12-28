import { BusinessLine, BusinessLineImportance, CatalogItem, Invoice, Partner } from '../types';

export const BUSINESS_LINE_IMPORTANCE_META: Record<
  BusinessLineImportance,
  { label: string; shortLabel: string; weight: number; badgeClass: string; pdfBg: string; pdfColor: string }
> = {
  CORE: {
    label: 'Estratégica (Principal)',
    shortLabel: 'Estratégica',
    weight: 4,
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    pdfBg: '#f3e8ff',
    pdfColor: '#6b21a8',
  },
  HIGH: {
    label: 'Alta',
    shortLabel: 'Alta',
    weight: 3,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pdfBg: '#ecfdf5',
    pdfColor: '#047857',
  },
  MEDIUM: {
    label: 'Media',
    shortLabel: 'Media',
    weight: 2,
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    pdfBg: '#eff6ff',
    pdfColor: '#1d4ed8',
  },
  LOW: {
    label: 'Complementaria',
    shortLabel: 'Complementaria',
    weight: 1,
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    pdfBg: '#f1f5f9',
    pdfColor: '#64748b',
  },
};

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

// ============================================================================
// GOALS & HISTORICAL TICKET PROJECTIONS
// ============================================================================

export interface BusinessLineGoalProjection {
  id: string;
  name: string;
  description?: string;
  importance?: BusinessLineImportance;
  color: string;
  historicalCount: number;
  avgTicket: number;
  ticketSource: 'HISTORY' | 'CATALOG' | 'NONE';
  periodRevenue: number;
  periodGoal: number;
  remainingAmount: number;
  progressPercent: number;
  salesNeededForGoal: number;
  salesNeededRemaining: number;
}

export interface GoalProjectionSummary {
  quarterLabel: string;
  monthRevenue: number;
  quarterRevenue: number;
  yearRevenue: number;
  monthProjected: number;
  quarterProjected: number;
  yearProjected: number;
  monthProgress: number;
  quarterProgress: number;
  yearProgress: number;
  remainingDaysInMonth: number;
  globalAvgTicket: number;
  globalTicketSource: 'HISTORY' | 'CATALOG' | 'NONE';
  globalHistoricalCount: number;
  globalSalesNeededMonth: number;
  globalSalesNeededQuarter: number;
  globalSalesNeededYear: number;
  lineProjections: BusinessLineGoalProjection[];
}

export const computeGoalProjections = (
  invoices: Invoice[],
  businessLines: BusinessLine[],
  partners: Partner[],
  catalogItems: CatalogItem[],
  targets: { monthlyTarget: number; quarterlyTarget: number; annualTarget: number },
  activePeriod: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'MIXED' = 'MONTHLY'
): GoalProjectionSummary => {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const currentQuarter = Math.floor(currentMonth / 3);
  const quarterLabel = `Q${currentQuarter + 1}`;

  const validInvoices = invoices.filter(
    (inv) =>
      inv.type === 'Invoice' &&
      inv.status !== 'Borrador' &&
      inv.status !== 'Rechazada' &&
      inv.status !== 'Incobrable'
  );

  // Global historical average ticket (across all valid invoices)
  const totalHistRevenue = validInvoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0);
  const catalogAvg =
    catalogItems.length > 0
      ? catalogItems.reduce((s, c) => s + (Number(c.price) || 0), 0) / catalogItems.length
      : 0;

  let globalAvgTicket = 0;
  let globalTicketSource: 'HISTORY' | 'CATALOG' | 'NONE' = 'NONE';
  if (validInvoices.length > 0 && totalHistRevenue > 0) {
    globalAvgTicket = totalHistRevenue / validInvoices.length;
    globalTicketSource = 'HISTORY';
  } else if (catalogAvg > 0) {
    globalAvgTicket = catalogAvg;
    globalTicketSource = 'CATALOG';
  }

  let monthRevenue = 0;
  let quarterRevenue = 0;
  let yearRevenue = 0;

  // Per-line accumulators
  const lineHistory = new Map<string, { sum: number; count: number }>();
  const linePeriodRev = new Map<string, number>();

  validInvoices.forEach((inv) => {
    const amt = Number(inv.total) || 0;
    const lineId = resolveInvoiceBusinessLineId(inv, catalogItems, partners);

    if (lineId) {
      const hist = lineHistory.get(lineId) || { sum: 0, count: 0 };
      hist.sum += amt;
      hist.count += 1;
      lineHistory.set(lineId, hist);
    }

    const d = getInvoiceGoalDate(inv);
    if (!d || d.getFullYear() !== currentYear) return;

    yearRevenue += amt;
    const inQuarter = Math.floor(d.getMonth() / 3) === currentQuarter;
    const inMonth = d.getMonth() === currentMonth;
    if (inQuarter) quarterRevenue += amt;
    if (inMonth) monthRevenue += amt;

    if (lineId) {
      const countsInSelectedPeriod =
        activePeriod === 'ANNUAL'
          ? true
          : activePeriod === 'QUARTERLY'
          ? inQuarter
          : inMonth;
      if (countsInSelectedPeriod) {
        linePeriodRev.set(lineId, (linePeriodRev.get(lineId) || 0) + amt);
      }
    }
  });

  // Run-rate projections
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const dayOfMonth = Math.max(1, now.getDate());
  const remainingDaysInMonth = Math.max(1, daysInMonth - dayOfMonth + 1);
  const monthProjected = Math.round((monthRevenue / dayOfMonth) * daysInMonth);

  const quarterStart = new Date(currentYear, currentQuarter * 3, 1);
  const quarterEnd = new Date(currentYear, currentQuarter * 3 + 3, 0);
  const daysInQuarter = Math.max(1, Math.round((quarterEnd.getTime() - quarterStart.getTime()) / 86400000) + 1);
  const dayOfQuarter = Math.max(1, Math.round((now.getTime() - quarterStart.getTime()) / 86400000) + 1);
  const quarterProjected = Math.round((quarterRevenue / dayOfQuarter) * daysInQuarter);

  const yearStart = new Date(currentYear, 0, 1);
  const dayOfYear = Math.max(1, Math.round((now.getTime() - yearStart.getTime()) / 86400000) + 1);
  const yearProjected = Math.round((yearRevenue / dayOfYear) * 365);

  const monthProgress = targets.monthlyTarget > 0 ? (monthRevenue / targets.monthlyTarget) * 100 : 0;
  const quarterProgress = targets.quarterlyTarget > 0 ? (quarterRevenue / targets.quarterlyTarget) * 100 : 0;
  const yearProgress = targets.annualTarget > 0 ? (yearRevenue / targets.annualTarget) * 100 : 0;

  const globalSalesNeededMonth =
    globalAvgTicket > 0 ? Math.ceil(Math.max(0, targets.monthlyTarget - monthRevenue) / globalAvgTicket) : 0;
  const globalSalesNeededQuarter =
    globalAvgTicket > 0 ? Math.ceil(Math.max(0, targets.quarterlyTarget - quarterRevenue) / globalAvgTicket) : 0;
  const globalSalesNeededYear =
    globalAvgTicket > 0 ? Math.ceil(Math.max(0, targets.annualTarget - yearRevenue) / globalAvgTicket) : 0;

  // Per Business Line projections
  const periodMultiplier = activePeriod === 'ANNUAL' ? 12 : activePeriod === 'QUARTERLY' ? 3 : 1;

  const lineProjections: BusinessLineGoalProjection[] = businessLines.map((line) => {
    const hist = lineHistory.get(line.id) || { sum: 0, count: 0 };
    const lineCatItems = catalogItems.filter((c) => c.businessLineId === line.id && c.price > 0);
    const lineCatAvg =
      lineCatItems.length > 0
        ? lineCatItems.reduce((s, c) => s + c.price, 0) / lineCatItems.length
        : 0;

    let avgTicket = 0;
    let ticketSource: 'HISTORY' | 'CATALOG' | 'NONE' = 'NONE';
    if (hist.count > 0 && hist.sum > 0) {
      avgTicket = hist.sum / hist.count;
      ticketSource = 'HISTORY';
    } else if (lineCatAvg > 0) {
      avgTicket = lineCatAvg;
      ticketSource = 'CATALOG';
    } else if (globalAvgTicket > 0) {
      avgTicket = globalAvgTicket;
      ticketSource = globalTicketSource;
    }

    const periodGoal = Math.round((line.monthlyGoal || 0) * periodMultiplier);
    const periodRevenue = linePeriodRev.get(line.id) || 0;
    const remainingAmount = Math.max(0, periodGoal - periodRevenue);
    const progressPercent = periodGoal > 0 ? Math.min(100, (periodRevenue / periodGoal) * 100) : 0;
    const salesNeededForGoal = avgTicket > 0 && periodGoal > 0 ? Math.ceil(periodGoal / avgTicket) : 0;
    const salesNeededRemaining = avgTicket > 0 && remainingAmount > 0 ? Math.ceil(remainingAmount / avgTicket) : 0;

    return {
      id: line.id,
      name: line.name,
      description: line.description,
      importance: line.importance,
      color: line.color || '#27bea5',
      historicalCount: hist.count,
      avgTicket: Math.round(avgTicket),
      ticketSource,
      periodRevenue,
      periodGoal,
      remainingAmount,
      progressPercent,
      salesNeededForGoal,
      salesNeededRemaining,
    };
  });

  // Sort by importance weight (highest first) when defined, keeping original order otherwise
  lineProjections.sort((a, b) => {
    const wa = a.importance ? BUSINESS_LINE_IMPORTANCE_META[a.importance].weight : 0;
    const wb = b.importance ? BUSINESS_LINE_IMPORTANCE_META[b.importance].weight : 0;
    if (wb !== wa) return wb - wa;
    return b.periodGoal - a.periodGoal;
  });

  return {
    quarterLabel,
    monthRevenue,
    quarterRevenue,
    yearRevenue,
    monthProjected,
    quarterProjected,
    yearProjected,
    monthProgress,
    quarterProgress,
    yearProgress,
    remainingDaysInMonth,
    globalAvgTicket: Math.round(globalAvgTicket),
    globalTicketSource,
    globalHistoricalCount: validInvoices.length,
    globalSalesNeededMonth,
    globalSalesNeededQuarter,
    globalSalesNeededYear,
    lineProjections,
  };
};
