import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import {
  TrendingUp,
  Layers,
  Handshake,
  Award,
  DollarSign,
  ArrowUpRight,
  ArrowDownLeft,
  Target,
} from 'lucide-react';
import { BusinessLine, CatalogItem, Invoice, Partner } from '../types';
import { computeSalesChannelAnalytics } from '../services/salesChannelsService';

interface SalesReportTabProps {
  invoices: Invoice[];
  businessLines: BusinessLine[];
  partners: Partner[];
  catalogItems: CatalogItem[];
  currencySymbol: string;
}

const SalesReportTab: React.FC<SalesReportTabProps> = ({
  invoices,
  businessLines,
  partners,
  catalogItems,
  currencySymbol,
}) => {
  const analytics = useMemo(
    () => computeSalesChannelAnalytics(invoices, businessLines, partners, catalogItems, currencySymbol),
    [invoices, businessLines, partners, catalogItems, currencySymbol]
  );

  // Monthly Evolution: Direct vs Partner Net Sales
  const monthlyData = useMemo(() => {
    const validSales = invoices.filter(
      (inv) =>
        inv.type === 'Invoice' &&
        inv.status !== 'Rechazada' &&
        inv.status !== 'Incobrable' &&
        inv.status !== 'Borrador'
    );

    const monthMap = new Map<string, { label: string; sortKey: string; directo: number; partners: number }>();

    validSales.forEach((inv) => {
      const d = new Date(inv.date);
      if (Number.isNaN(d.getTime())) return;
      const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
      const entry = monthMap.get(sortKey) || { label, sortKey, directo: 0, partners: 0 };

      if (inv.partnerId) {
        entry.partners += Number(inv.total) || 0;
      } else {
        entry.directo += Number(inv.total) || 0;
      }
      monthMap.set(sortKey, entry);
    });

    return Array.from(monthMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [invoices]);

  const activeLineCharts = analytics.byBusinessLine.filter((l) => l.netRevenue > 0);
  const activePartnerCharts = analytics.byPartner.filter((p) => p.netRevenue > 0);

  return (
    <div className="space-y-8 animate-in fade-in">
      {/* TOP 4 EXECUTIVE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ventas Brutas</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1c2938] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-[#1c2938]">
            {currencySymbol}{analytics.totalGross.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-slate-400 mt-1">{analytics.totalInvoices} facturas en el período</p>
        </div>

        <div className="bg-gradient-to-br from-[#1c2938] to-slate-800 p-6 rounded-3xl text-white shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">Ingreso Neto Real</span>
            <div className="w-9 h-9 rounded-xl bg-[#27bea5]/20 text-[#27bea5] flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black">
            {currencySymbol}{analytics.totalNet.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-slate-300 mt-1">
            Comisiones a partners: <span className="text-amber-300 font-bold">{currencySymbol}{analytics.totalPartnerPayouts.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Línea Principal</span>
            <div className="w-9 h-9 rounded-xl bg-[#27bea5]/10 text-[#27bea5] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          {analytics.topBusinessLine ? (
            <>
              <p className="text-xl font-black text-[#1c2938] truncate">{analytics.topBusinessLine.name}</p>
              <p className="text-xs font-bold text-[#27bea5] mt-1">
                {analytics.topBusinessLine.sharePercent}% del total ({currencySymbol}{analytics.topBusinessLine.netRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })})
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-400 mt-2">Sin ventas clasificadas aún</p>
          )}
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Partner #1</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          {analytics.topPartner ? (
            <>
              <p className="text-xl font-black text-[#1c2938] truncate">{analytics.topPartner.name}</p>
              <p className="text-xs font-bold text-blue-600 mt-1">
                {analytics.topPartner.sharePercent}% neto ({currencySymbol}{analytics.topPartner.netRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })})
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-400 mt-2">Sin ventas por partner aún</p>
          )}
        </div>
      </div>

      {/* MIX BAR: DIRECTO VS PARTNERS */}
      <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#1c2938] flex items-center gap-2">
            <Target className="w-4 h-4 text-[#27bea5]" /> Origen de Ingresos Netos: Directo vs Partners
          </h3>
          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="flex items-center gap-1.5 text-[#1c2938]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1c2938]" />
              Venta Directa: {analytics.directSharePercent}% ({currencySymbol}{analytics.directNet.toLocaleString(undefined, { maximumFractionDigits: 0 })})
            </span>
            <span className="flex items-center gap-1.5 text-[#27bea5]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#27bea5]" />
              Vía Partners: {analytics.partnerSharePercent}% ({currencySymbol}{analytics.partnerNet.toLocaleString(undefined, { maximumFractionDigits: 0 })})
            </span>
          </div>
        </div>
        <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex">
          <div
            className="h-full bg-[#1c2938] transition-all duration-500"
            style={{ width: `${analytics.directSharePercent}%` }}
          />
          <div
            className="h-full bg-[#27bea5] transition-all duration-500"
            style={{ width: `${analytics.partnerSharePercent}%` }}
          />
        </div>
      </div>

      {/* CHARTS ROW: BUSINESS LINES & PARTNERS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CHART 1: BY BUSINESS LINE */}
        <div className="bg-white p-6 md:p-7 rounded-3xl border border-slate-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#1c2938] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#27bea5]" /> Ingresos por Línea de Negocio
            </h3>
            <p className="text-xs text-slate-400">Qué unidad de tu negocio aporta más facturación neta.</p>
          </div>

          {activeLineCharts.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activeLineCharts}
                    dataKey="netRevenue"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={96}
                    paddingAngle={4}
                  >
                    {activeLineCharts.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => `${currencySymbol}${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                    contentStyle={{ borderRadius: '14px', border: '1px solid #f1f5f9', fontSize: '12px', fontWeight: 700 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
              Asigna líneas de negocio a tus facturas o productos del catálogo para ver esta gráfica.
            </div>
          )}

          {/* Legend */}
          {activeLineCharts.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-2">
              {activeLineCharts.map((line) => (
                <div key={line.id} className="flex items-center gap-2 text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: line.color }} />
                  <span>{line.name}</span>
                  <span className="text-[#1c2938]">{line.sharePercent}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* CHART 2: NET REVENUE BY PARTNER */}
        <div className="bg-white p-6 md:p-7 rounded-3xl border border-slate-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#1c2938] flex items-center gap-2">
              <Handshake className="w-5 h-5 text-blue-500" /> Aporte Neto por Partner
            </h3>
            <p className="text-xs text-slate-400">Ranking de partners según el ingreso neto que dejan a tu negocio.</p>
          </div>

          {activePartnerCharts.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activePartnerCharts} layout="vertical" margin={{ left: 10, right: 24, top: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" tickFormatter={(v) => `${currencySymbol}${v}`} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 12, fill: '#1c2938', fontWeight: 700 }} />
                  <Tooltip
                    formatter={(value: number) => `${currencySymbol}${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                    contentStyle={{ borderRadius: '14px', border: '1px solid #f1f5f9', fontSize: '12px', fontWeight: 700 }}
                  />
                  <Bar dataKey="netRevenue" name="Ingreso Neto" radius={[0, 10, 10, 0]} barSize={24}>
                    {activePartnerCharts.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
              Vincula un partner al crear tus facturas para visualizar el ranking aquí.
            </div>
          )}
        </div>
      </div>

      {/* MONTHLY EVOLUTION */}
      {monthlyData.length > 1 && (
        <div className="bg-white p-6 md:p-7 rounded-3xl border border-slate-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#1c2938]">Evolución Mensual: Directo vs Partners</h3>
            <p className="text-xs text-slate-400">Comparativa mes a mes del volumen facturado por canal.</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tickFormatter={(v) => `${currencySymbol}${v}`} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  formatter={(value: number) => `${currencySymbol}${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                  contentStyle={{ borderRadius: '14px', border: '1px solid #f1f5f9', fontSize: '12px', fontWeight: 700 }}
                />
                <Bar dataKey="directo" name="Venta Directa" stackId="a" fill="#1c2938" radius={[0, 0, 4, 4]} />
                <Bar dataKey="partners" name="Vía Partners" stackId="a" fill="#27bea5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* CLEAR SUMMARY TABLES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* TABLE 1: BUSINESS LINES */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <h3 className="text-base font-bold text-[#1c2938]">Desglose por Línea de Negocio</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">Línea</th>
                  <th className="px-4 py-3 text-right">Ventas</th>
                  <th className="px-4 py-3 text-right">Ticket Prom.</th>
                  <th className="px-4 py-3 text-right">Neto</th>
                  <th className="px-5 py-3 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {analytics.byBusinessLine.length > 0 ? (
                  analytics.byBusinessLine.map((line) => (
                    <tr key={line.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-bold text-[#1c2938] flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: line.color }} />
                        {line.name}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-500 font-semibold">{line.invoiceCount}</td>
                      <td className="px-4 py-3.5 text-right text-slate-500">
                        {currencySymbol}{line.avgTicket.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="px-4 py-3.5 text-right font-black text-[#1c2938]">
                        {currencySymbol}{line.netRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#27bea5]/10 text-[#27bea5]">
                          {line.sharePercent}%
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-400 text-xs">
                      No hay líneas de negocio con datos en este período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* TABLE 2: PARTNERS */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <h3 className="text-base font-bold text-[#1c2938]">Rendimiento por Partner</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">Partner</th>
                  <th className="px-4 py-3 text-right">Bruto</th>
                  <th className="px-4 py-3 text-right">Comisión</th>
                  <th className="px-4 py-3 text-right">Neto</th>
                  <th className="px-5 py-3 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {analytics.byPartner.length > 0 ? (
                  analytics.byPartner.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-[#1c2938] flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                          <span>{p.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                          {p.flowType === 'INCOMING' ? (
                            <ArrowDownLeft className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3 text-blue-500" />
                          )}
                          <span>{p.dealSummary}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-500">
                        {currencySymbol}{p.grossVolume.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="px-4 py-3.5 text-right text-amber-600 font-semibold">
                        {p.partnerPayout > 0 ? `${currencySymbol}${p.partnerPayout.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-black text-[#1c2938]">
                        {currencySymbol}{p.netRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-600">
                          {p.sharePercent}%
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-400 text-xs">
                      No hay partners registrados aún.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SalesReportTab;
