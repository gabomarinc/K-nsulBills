import React, { useMemo, useRef, useState } from 'react';
import {
  Target,
  TrendingUp,
  Sparkles,
  Download,
  Loader2,
  Layers,
  ShoppingBag,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import html2pdf from 'html2pdf.js';
import {
  AppView,
  BusinessLine,
  CatalogItem,
  Invoice,
  Partner,
  UserProfile,
} from '../types';
import { computeGoalProjections, BUSINESS_LINE_IMPORTANCE_META } from '../services/salesChannelsService';
import { generateGoalProjectionAnalysis, GoalAiPlan, AI_ERROR_INVALID_KEY } from '../services/geminiService';
import GoalSimulatorPanel from './GoalSimulatorPanel';
import { useAlert } from './AlertSystem';

interface GoalsDashboardProps {
  currentUser: UserProfile;
  invoices: Invoice[];
  businessLines: BusinessLine[];
  partners: Partner[];
  catalogItems: CatalogItem[];
  currencySymbol: string;
  onUpdateProfile: (updated: UserProfile) => Promise<void>;
  onSaveBusinessLine?: (line: BusinessLine) => Promise<void>;
  onNavigate?: (view: AppView) => void;
}

const GoalsDashboard: React.FC<GoalsDashboardProps> = ({
  currentUser,
  invoices,
  businessLines,
  partners,
  catalogItems,
  currencySymbol,
  onUpdateProfile,
  onSaveBusinessLine,
  onNavigate,
}) => {
  const alert = useAlert();
  const pdfRef = useRef<HTMLDivElement>(null);

  const salesChannelsEnabled = !!currentUser.businessModules?.salesChannelsEnabled;
  const hasAiAccess = !!currentUser.apiKeys?.gemini || !!currentUser.apiKeys?.openai;

  const monthlyTarget =
    currentUser.goalConfig?.monthlyTarget ||
    currentUser.hourlyRateConfig?.targetIncome ||
    5000;
  const quarterlyTarget =
    currentUser.goalConfig?.quarterlyTarget || monthlyTarget * 3;
  const annualTarget =
    currentUser.goalConfig?.annualTarget || monthlyTarget * 12;
  const activePeriod = currentUser.goalConfig?.periodMode || 'MONTHLY';

  const [viewHorizon, setViewHorizon] = useState<'MONTHLY' | 'QUARTERLY' | 'ANNUAL'>(
    activePeriod === 'ANNUAL' ? 'ANNUAL' : activePeriod === 'QUARTERLY' ? 'QUARTERLY' : 'MONTHLY'
  );

  const [aiPlan, setAiPlan] = useState<GoalAiPlan | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const projection = useMemo(
    () =>
      computeGoalProjections(
        invoices,
        businessLines,
        partners,
        catalogItems,
        { monthlyTarget, quarterlyTarget, annualTarget },
        viewHorizon
      ),
    [invoices, businessLines, partners, catalogItems, monthlyTarget, quarterlyTarget, annualTarget, viewHorizon]
  );

  const buildFallbackPlan = (): GoalAiPlan => {
    const onTrack = projection.monthProjected >= monthlyTarget;
    const linesWithGoals = projection.lineProjections.filter((l) => l.periodGoal > 0);
    // Prioritize lines marked CORE/HIGH importance first, then highest remaining gap
    const topPriorityLine = [...linesWithGoals].sort((a, b) => {
      const wa = a.importance ? BUSINESS_LINE_IMPORTANCE_META[a.importance].weight : 0;
      const wb = b.importance ? BUSINESS_LINE_IMPORTANCE_META[b.importance].weight : 0;
      if (wb !== wa) return wb - wa;
      return b.remainingAmount - a.remainingAmount;
    })[0];

    return {
      statusVerdict: onTrack ? 'Ritmo sólido hacia la meta' : 'Requiere acelerar cierre comercial',
      executiveSummary: `Actualmente llevas ${currencySymbol}${Math.round(projection.monthRevenue).toLocaleString()} facturados este mes (${Math.round(projection.monthProgress)}% de tu meta de ${currencySymbol}${monthlyTarget.toLocaleString()}). Con tu ticket promedio de ${currencySymbol}${projection.globalAvgTicket.toLocaleString()}, necesitas cerrar ${projection.globalSalesNeededMonth} ventas adicionales este mes.`,
      projectionNote: `Al ritmo actual cerrarías el mes en ${currencySymbol}${projection.monthProjected.toLocaleString()} y el año en ${currencySymbol}${projection.yearProjected.toLocaleString()} frente a tu objetivo anual de ${currencySymbol}${annualTarget.toLocaleString()}.`,
      actionPlan: [
        projection.globalSalesNeededMonth > 0
          ? `Enfócate en cerrar ${projection.globalSalesNeededMonth} ventas de ticket promedio (${currencySymbol}${projection.globalAvgTicket.toLocaleString()}) en los próximos ${projection.remainingDaysInMonth} días.`
          : 'Mantén el ritmo actual y adelanta cierres del próximo mes o trimestre.',
        topPriorityLine
          ? `Prioriza la línea "${topPriorityLine.name}"${topPriorityLine.importance ? ` (importancia ${BUSINESS_LINE_IMPORTANCE_META[topPriorityLine.importance].shortLabel})` : ''}: le faltan ${currencySymbol}${Math.round(topPriorityLine.remainingAmount).toLocaleString()} (~${topPriorityLine.salesNeededRemaining} ventas).`
          : 'Define metas por línea de negocio en tu catálogo para enfocar tus esfuerzos comerciales.',
        'Da seguimiento inmediato a tus cotizaciones abiertas para acelerar el flujo de caja del período.',
        'Revisa semanalmente el avance desde la sección Metas para ajustar el ritmo antes de fin de mes.',
      ],
    };
  };

  const buildAiContext = () => {
    const linesText = projection.lineProjections
      .map((l) => {
        const impLabel = l.importance ? BUSINESS_LINE_IMPORTANCE_META[l.importance].label : 'Sin prioridad definida';
        const descPart = l.description ? ` | Descripción: ${l.description}` : '';
        return `- ${l.name} [Importancia: ${impLabel}]: Facturado ${currencySymbol}${Math.round(l.periodRevenue)}, Meta ${currencySymbol}${l.periodGoal}, Ticket Promedio ${currencySymbol}${l.avgTicket} (${l.ticketSource}), Ventas faltantes: ${l.salesNeededRemaining}${descPart}`;
      })
      .join('\n');

    return `
Empresa: ${currentUser.name}
Enfoque de Meta: ${currentUser.goalConfig?.focusNote || 'Crecimiento general'}
Modalidad: ${activePeriod}
Moneda: ${currencySymbol}
Meta Mensual: ${currencySymbol}${monthlyTarget} | Facturado Mes: ${currencySymbol}${Math.round(projection.monthRevenue)} (${Math.round(projection.monthProgress)}%) | Proyección Cierre Mes: ${currencySymbol}${projection.monthProjected}
Meta Trimestral (${projection.quarterLabel}): ${currencySymbol}${quarterlyTarget} | Facturado Trimestre: ${currencySymbol}${Math.round(projection.quarterRevenue)} (${Math.round(projection.quarterProgress)}%) | Proyección Trimestre: ${currencySymbol}${projection.quarterProjected}
Meta Anual: ${currencySymbol}${annualTarget} | Facturado Año: ${currencySymbol}${Math.round(projection.yearRevenue)} (${Math.round(projection.yearProgress)}%) | Proyección Anual: ${currencySymbol}${projection.yearProjected}
Ticket Promedio Histórico Global: ${currencySymbol}${projection.globalAvgTicket} (basado en ${projection.globalHistoricalCount} facturas)
Ventas adicionales necesarias este mes: ${projection.globalSalesNeededMonth}
Días restantes del mes: ${projection.remainingDaysInMonth}
Líneas de Negocio (horizonte ${viewHorizon}):
${linesText || 'Sin líneas configuradas'}
    `.trim();
  };

  const handleGenerateAiPlan = async (): Promise<GoalAiPlan> => {
    setIsGeneratingAi(true);
    try {
      if (hasAiAccess) {
        try {
          const res = await generateGoalProjectionAnalysis(buildAiContext(), currentUser.apiKeys);
          if (res) {
            setAiPlan(res);
            alert.addToast('success', 'Análisis IA Listo', 'Plan estratégico generado con tus datos reales.');
            return res;
          }
        } catch (err: any) {
          if (err?.message === AI_ERROR_INVALID_KEY) {
            alert.addToast(
              'warning',
              'API Key de IA inválida',
              'Tu clave de Gemini/OpenAI fue rechazada. Revísala en Ajustes → Inteligencia Artificial. Se usó el análisis automático.'
            );
          }
        }
      }
      const fallback = buildFallbackPlan();
      setAiPlan(fallback);
      if (!hasAiAccess) {
        alert.addToast('info', 'Plan Calculado', 'Se generó el análisis estratégico con tus métricas reales (configura tu API Key IA en Ajustes para insights avanzados).');
      }
      return fallback;
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      // Ensure AI / strategic plan is populated before generating PDF
      if (!aiPlan) {
        await handleGenerateAiPlan();
        // Allow React a tick to render the updated PDF template
        await new Promise((r) => setTimeout(r, 250));
      }

      if (!pdfRef.current) return;

      const opt = {
        margin: [10, 10, 10, 10] as [number, number, number, number],
        filename: `Plan_Metas_Proyeccion_${currentUser.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const },
      };

      await html2pdf().set(opt).from(pdfRef.current).save();
      alert.addToast('success', 'PDF Exportado', 'Tu Plan de Metas y Proyección se descargó correctamente.');
    } catch (e) {
      console.error('Goal PDF Export Error:', e);
      alert.addToast('error', 'Error al exportar', 'No se pudo generar el PDF. Intenta de nuevo.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const horizonLabel =
    viewHorizon === 'ANNUAL'
      ? `Año ${new Date().getFullYear()}`
      : viewHorizon === 'QUARTERLY'
      ? `Trimestre ${projection.quarterLabel}`
      : 'Mes Actual';

  const activeSalesNeeded =
    viewHorizon === 'ANNUAL'
      ? projection.globalSalesNeededYear
      : viewHorizon === 'QUARTERLY'
      ? projection.globalSalesNeededQuarter
      : projection.globalSalesNeededMonth;

  const activeTargetVal =
    viewHorizon === 'ANNUAL'
      ? annualTarget
      : viewHorizon === 'QUARTERLY'
      ? quarterlyTarget
      : monthlyTarget;

  const activeRevenueVal =
    viewHorizon === 'ANNUAL'
      ? projection.yearRevenue
      : viewHorizon === 'QUARTERLY'
      ? projection.quarterRevenue
      : projection.monthRevenue;

  const effectivePlan = aiPlan || buildFallbackPlan();

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-5 border-b border-slate-100 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-3 py-1 rounded-full bg-[#27bea5]/10 text-[#27bea5] text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" /> Estrategia & Crecimiento
            </span>
          </div>
          <h1 className="text-3xl font-bold text-[#1c2938] tracking-tight">Metas y Proyección</h1>
          <p className="text-slate-500 mt-1 text-base font-light">
            Define tus objetivos, descubre cuántas ventas necesitas según tu ticket promedio y exporta tu plan con IA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleGenerateAiPlan}
            disabled={isGeneratingAi}
            className="px-4 py-3 rounded-2xl bg-white border border-slate-200 hover:border-[#27bea5] text-[#1c2938] font-bold text-sm transition-all flex items-center gap-2 shadow-sm disabled:opacity-60"
          >
            {isGeneratingAi ? <Loader2 className="w-4 h-4 animate-spin text-[#27bea5]" /> : <Sparkles className="w-4 h-4 text-[#27bea5]" />}
            {aiPlan ? 'Actualizar Análisis IA' : 'Analizar con IA'}
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf || isGeneratingAi}
            className="px-5 py-3 rounded-2xl bg-[#1c2938] hover:bg-[#27bea5] text-white font-bold text-sm transition-all flex items-center gap-2 shadow-lg hover:-translate-y-0.5 disabled:opacity-60"
          >
            {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {isExportingPdf ? 'Generando PDF...' : 'Exportar Plan PDF (IA)'}
          </button>
        </div>
      </div>

      {/* SECTION 1: GOAL SIMULATOR (Dark Studio Signature Card) */}
      <GoalSimulatorPanel
        currentUser={currentUser}
        invoices={invoices}
        businessLines={businessLines}
        salesChannelsEnabled={salesChannelsEnabled}
        currencySymbol={currencySymbol}
        onUpdateProfile={onUpdateProfile}
        onSaveBusinessLine={onSaveBusinessLine}
      />

      {/* SECTION 2: RUN-RATE PROJECTIONS (3 HORIZONS) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            title: 'Proyección Cierre del Mes',
            projected: projection.monthProjected,
            target: monthlyTarget,
            actual: projection.monthRevenue,
            color: 'text-[#27bea5]',
            badgeBg: 'bg-[#27bea5]/10 text-[#27bea5]',
          },
          {
            title: `Proyección Trimestre (${projection.quarterLabel})`,
            projected: projection.quarterProjected,
            target: quarterlyTarget,
            actual: projection.quarterRevenue,
            color: 'text-blue-600',
            badgeBg: 'bg-blue-50 text-blue-600',
          },
          {
            title: `Proyección Anual ${new Date().getFullYear()}`,
            projected: projection.yearProjected,
            target: annualTarget,
            actual: projection.yearRevenue,
            color: 'text-amber-600',
            badgeBg: 'bg-amber-50 text-amber-700',
          },
        ].map((card) => {
          const onTrack = card.projected >= card.target;
          const pctProj = card.target > 0 ? Math.round((card.projected / card.target) * 100) : 0;
          return (
            <div key={card.title} className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{card.title}</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${onTrack ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {onTrack ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                  {pctProj}% de meta
                </span>
              </div>
              <p className="text-3xl font-black text-[#1c2938]">
                {currencySymbol}{card.projected.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500">
                Actual: <strong className="text-[#1c2938]">{currencySymbol}{Math.round(card.actual).toLocaleString()}</strong> · Meta: <strong className="text-[#1c2938]">{currencySymbol}{card.target.toLocaleString()}</strong>
              </p>
            </div>
          );
        })}
      </div>

      {/* SECTION 3: HISTORICAL TICKET & SALES NEEDED (GLOBAL + BY BUSINESS LINE) */}
      <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#1c2938] flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#27bea5]" />
              ¿Cuántas ventas necesitas para lograr tu meta?
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Calculado automáticamente con tu ticket promedio histórico de facturación.
            </p>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl self-start">
            {([
              { id: 'MONTHLY', label: 'Mensual' },
              { id: 'QUARTERLY', label: 'Trimestral' },
              { id: 'ANNUAL', label: 'Anual' },
            ] as const).map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setViewHorizon(h.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewHorizon === h.id ? 'bg-[#1c2938] text-white shadow-sm' : 'text-slate-500 hover:text-[#1c2938]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        {/* GLOBAL SUMMARY STRIP */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-100">
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ticket Promedio Global</span>
            <p className="text-2xl font-black text-[#1c2938] mt-1">
              {currencySymbol}{projection.globalAvgTicket.toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-400">
              {projection.globalTicketSource === 'HISTORY'
                ? `Basado en ${projection.globalHistoricalCount} facturas reales`
                : projection.globalTicketSource === 'CATALOG'
                ? 'Estimado según tu catálogo'
                : 'Agrega facturas o productos para calcular'}
            </span>
          </div>

          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Faltante ({horizonLabel})</span>
            <p className="text-2xl font-black text-[#1c2938] mt-1">
              {currencySymbol}{Math.max(0, Math.round(activeTargetVal - activeRevenueVal)).toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-400">
              Llevas {currencySymbol}{Math.round(activeRevenueVal).toLocaleString()} de {currencySymbol}{activeTargetVal.toLocaleString()}
            </span>
          </div>

          <div className="bg-[#1c2938] text-white rounded-2xl p-4 flex flex-col justify-center">
            <span className="text-[10px] font-bold text-[#27bea5] uppercase tracking-wider">Ventas Faltantes Estimadas</span>
            <p className="text-3xl font-black mt-0.5">
              {activeSalesNeeded > 0 ? `${activeSalesNeeded} ${activeSalesNeeded === 1 ? 'venta' : 'ventas'}` : '¡Meta alcanzada!'}
            </p>
            <span className="text-[11px] text-slate-300">Para completar {horizonLabel.toLowerCase()}</span>
          </div>
        </div>

        {/* PER BUSINESS LINE BREAKDOWN */}
        {salesChannelsEnabled && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1c2938] uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#27bea5]" /> Desglose de Ventas Necesarias por Línea de Negocio
              </h3>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(AppView.CATALOG)}
                  className="text-xs font-bold text-[#27bea5] hover:underline flex items-center gap-1"
                >
                  Editar líneas en Catálogo <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {projection.lineProjections.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3 rounded-l-xl">Línea de Negocio</th>
                      <th className="px-4 py-3 text-right">Ticket Promedio</th>
                      <th className="px-4 py-3 text-right">Facturado</th>
                      <th className="px-4 py-3 text-right">Meta ({horizonLabel})</th>
                      <th className="px-4 py-3 text-right">Ventas p/ Meta</th>
                      <th className="px-4 py-3 text-right rounded-r-xl">Faltan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projection.lineProjections.map((line) => (
                      <tr key={line.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2.5">
                            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: line.color }} />
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#1c2938]">{line.name}</span>
                                {line.importance && (
                                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${BUSINESS_LINE_IMPORTANCE_META[line.importance].badgeClass}`}>
                                    {BUSINESS_LINE_IMPORTANCE_META[line.importance].shortLabel}
                                  </span>
                                )}
                              </div>
                              {line.description && (
                                <span className="block text-[11px] text-slate-400 line-clamp-1 max-w-xs mt-0.5">
                                  {line.description}
                                </span>
                              )}
                              <div className="w-28 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${line.progressPercent}%`, backgroundColor: line.color }}
                                />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <span className="font-bold text-[#1c2938]">
                            {line.avgTicket > 0 ? `${currencySymbol}${line.avgTicket.toLocaleString()}` : '—'}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            {line.ticketSource === 'HISTORY'
                              ? `${line.historicalCount} fact. reales`
                              : line.ticketSource === 'CATALOG'
                              ? 'Catálogo'
                              : 'Sin datos'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right font-semibold text-slate-600">
                          {currencySymbol}{Math.round(line.periodRevenue).toLocaleString()}
                        </td>
                        <td className="px-4 py-4 text-right font-bold text-[#1c2938]">
                          {line.periodGoal > 0 ? `${currencySymbol}${line.periodGoal.toLocaleString()}` : <span className="text-slate-300">Sin meta</span>}
                        </td>
                        <td className="px-4 py-4 text-right text-slate-500 font-semibold">
                          {line.salesNeededForGoal > 0 ? `${line.salesNeededForGoal}` : '—'}
                        </td>
                        <td className="px-4 py-4 text-right">
                          {line.periodGoal <= 0 ? (
                            <span className="text-xs text-slate-300">—</span>
                          ) : line.salesNeededRemaining === 0 ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                              ¡Lograda!
                            </span>
                          ) : (
                            <span className="px-3 py-1 rounded-full text-xs font-black bg-[#27bea5]/15 text-[#1c2938]">
                              {line.salesNeededRemaining} {line.salesNeededRemaining === 1 ? 'venta' : 'ventas'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center">
                <p className="text-sm text-slate-500">
                  Crea tus líneas de negocio en Catálogo y asígnales meta mensual para ver cuántas ventas necesitas por cada una.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 4: AI STRATEGIC ANALYSIS CARD */}
      <div className="bg-gradient-to-br from-[#1c2938] to-slate-900 rounded-[2rem] p-6 md:p-8 text-white shadow-xl space-y-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-72 h-72 bg-[#27bea5] rounded-full blur-[110px] opacity-15 pointer-events-none -translate-y-1/2 translate-x-1/2" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#27bea5]/20 text-[#27bea5]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold">Diagnóstico y Plan de Acción IA</h3>
              <p className="text-xs text-slate-400">
                {aiPlan ? effectivePlan.statusVerdict : 'Resumen automático listo para incluir en tu reporte PDF'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateAiPlan}
            disabled={isGeneratingAi}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          >
            {isGeneratingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {aiPlan ? 'Regenerar con IA' : 'Enriquecer con IA'}
          </button>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3 bg-white/5 p-5 rounded-2xl border border-white/10">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#27bea5]">Resumen Ejecutivo</span>
            <p className="text-sm text-slate-200 leading-relaxed">{effectivePlan.executiveSummary}</p>
            <div className="pt-2 border-t border-white/10">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Proyección</span>
              <p className="text-xs text-slate-300 leading-relaxed">{effectivePlan.projectionNote}</p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white/5 p-5 rounded-2xl border border-white/10 space-y-3">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#27bea5]">Plan de Acción Recomendado</span>
            <ul className="space-y-2.5">
              {effectivePlan.actionPlan.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#27bea5]/20 text-[#27bea5] text-xs font-black flex items-center justify-center flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* HIDDEN CLEAN PRINTABLE PDF TEMPLATE */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none">
        <div
          ref={pdfRef}
          style={{
            width: '190mm',
            padding: '12mm',
            backgroundColor: '#ffffff',
            color: '#1c2938',
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          }}
        >
          {/* PDF Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #27bea5', paddingBottom: '12px', marginBottom: '18px' }}>
            <div>
              <p style={{ fontSize: '10px', fontWeight: 700, color: '#27bea5', textTransform: 'uppercase', letterSpacing: '1.5px', margin: 0 }}>
                Plan Estratégico de Metas y Proyección
              </p>
              <h1 style={{ fontSize: '22px', fontWeight: 800, color: '#1c2938', margin: '4px 0 0 0' }}>
                {currentUser.name}
              </h1>
              {currentUser.goalConfig?.focusNote && (
                <p style={{ fontSize: '11px', color: '#64748b', margin: '4px 0 0 0', fontStyle: 'italic' }}>
                  "{currentUser.goalConfig.focusNote}"
                </p>
              )}
            </div>
            <div style={{ textAlign: 'right', fontSize: '11px', color: '#64748b' }}>
              <p style={{ margin: 0, fontWeight: 700, color: '#1c2938' }}>
                Fecha: {new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              <p style={{ margin: '3px 0 0 0' }}>Modalidad: {activePeriod}</p>
            </div>
          </div>

          {/* 3 Horizons Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '18px' }}>
            {[
              { label: 'Meta Mensual', target: monthlyTarget, actual: projection.monthRevenue, proj: projection.monthProjected, pct: projection.monthProgress },
              { label: `Meta Trimestral (${projection.quarterLabel})`, target: quarterlyTarget, actual: projection.quarterRevenue, proj: projection.quarterProjected, pct: projection.quarterProgress },
              { label: `Meta Anual ${new Date().getFullYear()}`, target: annualTarget, actual: projection.yearRevenue, proj: projection.yearProjected, pct: projection.yearProgress },
            ].map((b) => (
              <div key={b.label} style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px' }}>
                <p style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', margin: 0 }}>{b.label}</p>
                <p style={{ fontSize: '18px', fontWeight: 800, color: '#1c2938', margin: '4px 0' }}>
                  {currencySymbol}{b.target.toLocaleString()}
                </p>
                <p style={{ fontSize: '10px', color: '#475569', margin: 0 }}>
                  Actual: <strong>{currencySymbol}{Math.round(b.actual).toLocaleString()}</strong> ({Math.round(b.pct)}%)
                </p>
                <p style={{ fontSize: '10px', color: '#27bea5', fontWeight: 700, margin: '2px 0 0 0' }}>
                  Proyección: {currencySymbol}{b.proj.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {/* Ticket Promedio & Ventas Necesarias */}
          <div style={{ backgroundColor: '#1c2938', color: '#ffffff', borderRadius: '10px', padding: '14px', marginBottom: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <p style={{ fontSize: '9px', fontWeight: 700, color: '#27bea5', textTransform: 'uppercase', margin: 0 }}>
                Cálculo por Ticket Promedio Histórico
              </p>
              <p style={{ fontSize: '13px', margin: '4px 0 0 0' }}>
                Ticket Promedio: <strong>{currencySymbol}{projection.globalAvgTicket.toLocaleString()}</strong> ({projection.globalHistoricalCount} facturas)
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '9px', color: '#94a3b8', margin: 0 }}>VENTAS FALTANTES ({horizonLabel.toUpperCase()})</p>
              <p style={{ fontSize: '20px', fontWeight: 800, color: '#27bea5', margin: '2px 0 0 0' }}>
                {activeSalesNeeded > 0 ? `${activeSalesNeeded} ventas` : '¡Meta cumplida!'}
              </p>
            </div>
          </div>

          {/* Business Lines Table */}
          {projection.lineProjections.length > 0 && (
            <div style={{ marginBottom: '18px' }}>
              <h2 style={{ fontSize: '13px', fontWeight: 800, color: '#1c2938', margin: '0 0 8px 0' }}>
                Metas y Ventas Necesarias por Línea de Negocio ({horizonLabel})
              </h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', color: '#475569' }}>
                    <th style={{ padding: '7px 8px', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>Línea de Negocio</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', borderBottom: '1px solid #cbd5e1' }}>Ticket Prom.</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', borderBottom: '1px solid #cbd5e1' }}>Facturado</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', borderBottom: '1px solid #cbd5e1' }}>Meta</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', borderBottom: '1px solid #cbd5e1' }}>Ventas Faltantes</th>
                  </tr>
                </thead>
                <tbody>
                  {projection.lineProjections.map((l) => (
                    <tr key={l.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '7px 8px', fontWeight: 700 }}>
                        {l.name}
                        {l.importance && (
                          <span style={{
                            marginLeft: '6px',
                            fontSize: '8px',
                            padding: '2px 6px',
                            borderRadius: '999px',
                            backgroundColor: BUSINESS_LINE_IMPORTANCE_META[l.importance].pdfBg,
                            color: BUSINESS_LINE_IMPORTANCE_META[l.importance].pdfColor,
                          }}>
                            {BUSINESS_LINE_IMPORTANCE_META[l.importance].shortLabel}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '7px 8px', textAlign: 'right' }}>{currencySymbol}{l.avgTicket.toLocaleString()}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right' }}>{currencySymbol}{Math.round(l.periodRevenue).toLocaleString()}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700 }}>{currencySymbol}{l.periodGoal.toLocaleString()}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700, color: '#0f766e' }}>
                        {l.periodGoal <= 0 ? '—' : l.salesNeededRemaining === 0 ? 'Lograda' : `${l.salesNeededRemaining} ventas`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* AI Analysis & Action Plan */}
          <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderLeft: '4px solid #27bea5', borderRadius: '10px', padding: '14px' }}>
            <p style={{ fontSize: '10px', fontWeight: 800, color: '#27bea5', textTransform: 'uppercase', margin: '0 0 6px 0' }}>
              Análisis Estratégico y Plan de Acción IA · {effectivePlan.statusVerdict}
            </p>
            <p style={{ fontSize: '11px', color: '#334155', lineHeight: 1.5, margin: '0 0 8px 0' }}>
              {effectivePlan.executiveSummary}
            </p>
            <p style={{ fontSize: '10px', color: '#475569', lineHeight: 1.5, margin: '0 0 10px 0' }}>
              <strong>Proyección:</strong> {effectivePlan.projectionNote}
            </p>
            <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '10.5px', color: '#1e293b', lineHeight: 1.6 }}>
              {effectivePlan.actionPlan.map((step, i) => (
                <li key={i} style={{ marginBottom: '4px' }}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GoalsDashboard;
