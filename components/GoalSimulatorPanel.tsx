import React, { useEffect, useMemo, useState } from 'react';
import {
  Target,
  DollarSign,
  Calendar,
  TrendingUp,
  Layers,
  Save,
  CheckCircle2,
  Sparkles,
  Flame,
  Equal,
  Split,
  X,
} from 'lucide-react';
import {
  BusinessGoalConfig,
  BusinessLine,
  GoalPeriodMode,
  GoalSidebarDisplay,
  Invoice,
  UserProfile,
} from '../types';
import { getInvoiceGoalDate } from '../services/salesChannelsService';

interface GoalSimulatorPanelProps {
  currentUser: UserProfile;
  invoices: Invoice[];
  businessLines: BusinessLine[];
  salesChannelsEnabled: boolean;
  currencySymbol: string;
  onUpdateProfile: (updated: UserProfile) => Promise<void>;
  onSaveBusinessLine?: (line: BusinessLine) => Promise<void>;
  onClose?: () => void;
}

const GoalSimulatorPanel: React.FC<GoalSimulatorPanelProps> = ({
  currentUser,
  invoices,
  businessLines,
  salesChannelsEnabled,
  currencySymbol,
  onUpdateProfile,
  onSaveBusinessLine,
  onClose,
}) => {
  const initialMonthly =
    currentUser.goalConfig?.monthlyTarget ||
    currentUser.hourlyRateConfig?.targetIncome ||
    5000;

  const [periodMode, setPeriodMode] = useState<GoalPeriodMode>(
    currentUser.goalConfig?.periodMode || 'MONTHLY'
  );
  const [monthlyTarget, setMonthlyTarget] = useState<number>(initialMonthly);
  const [quarterlyTarget, setQuarterlyTarget] = useState<number>(
    currentUser.goalConfig?.quarterlyTarget || initialMonthly * 3
  );
  const [annualTarget, setAnnualTarget] = useState<number>(
    currentUser.goalConfig?.annualTarget || initialMonthly * 12
  );
  const [focusNote, setFocusNote] = useState<string>(
    currentUser.goalConfig?.focusNote || ''
  );
  const [sidebarDisplayPeriod, setSidebarDisplayPeriod] = useState<GoalSidebarDisplay>(
    currentUser.goalConfig?.sidebarDisplayPeriod || 'AUTO'
  );

  // Local editable map of business line monthly goals
  const [lineGoals, setLineGoals] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    businessLines.forEach((l) => {
      map[l.id] = l.monthlyGoal || 0;
    });
    return map;
  });

  useEffect(() => {
    setLineGoals((prev) => {
      const next: Record<string, number> = { ...prev };
      businessLines.forEach((l) => {
        if (next[l.id] === undefined) next[l.id] = l.monthlyGoal || 0;
      });
      return next;
    });
  }, [businessLines]);

  const [isSaving, setIsSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  // Auto-distribute handlers
  const handleMonthlyChange = (val: number) => {
    const clean = Math.max(0, val || 0);
    setMonthlyTarget(clean);
    if (periodMode !== 'MIXED') {
      setQuarterlyTarget(Math.round(clean * 3));
      setAnnualTarget(Math.round(clean * 12));
    }
    setSavedOk(false);
  };

  const handleQuarterlyChange = (val: number) => {
    const clean = Math.max(0, val || 0);
    setQuarterlyTarget(clean);
    if (periodMode !== 'MIXED') {
      setMonthlyTarget(Math.round(clean / 3));
      setAnnualTarget(Math.round(clean * 4));
    }
    setSavedOk(false);
  };

  const handleAnnualChange = (val: number) => {
    const clean = Math.max(0, val || 0);
    setAnnualTarget(clean);
    if (periodMode !== 'MIXED') {
      setQuarterlyTarget(Math.round(clean / 4));
      setMonthlyTarget(Math.round(clean / 12));
    }
    setSavedOk(false);
  };

  const handleModeSwitch = (mode: GoalPeriodMode) => {
    setPeriodMode(mode);
    if (mode === 'MONTHLY') {
      setQuarterlyTarget(Math.round(monthlyTarget * 3));
      setAnnualTarget(Math.round(monthlyTarget * 12));
    } else if (mode === 'QUARTERLY') {
      setMonthlyTarget(Math.round(quarterlyTarget / 3));
      setAnnualTarget(Math.round(quarterlyTarget * 4));
    } else if (mode === 'ANNUAL') {
      setQuarterlyTarget(Math.round(annualTarget / 4));
      setMonthlyTarget(Math.round(annualTarget / 12));
    }
    setSavedOk(false);
  };

  // Multiplier for displaying Business Line goals according to active mode
  const linePeriodMultiplier =
    periodMode === 'ANNUAL' ? 12 : periodMode === 'QUARTERLY' ? 3 : 1;
  const linePeriodLabel =
    periodMode === 'ANNUAL' ? '/año' : periodMode === 'QUARTERLY' ? '/trim' : '/mes';

  const totalLinesMonthly = useMemo(
    () =>
      businessLines.reduce((sum, l) => sum + (Number(lineGoals[l.id]) || 0), 0),
    [businessLines, lineGoals]
  );

  const handleMatchGlobalToLines = () => {
    if (totalLinesMonthly <= 0) return;
    setMonthlyTarget(Math.round(totalLinesMonthly));
    setQuarterlyTarget(Math.round(totalLinesMonthly * 3));
    setAnnualTarget(Math.round(totalLinesMonthly * 12));
    setSavedOk(false);
  };

  const handleDistributeEvenlyToLines = () => {
    if (businessLines.length === 0 || monthlyTarget <= 0) return;
    const perLine = Math.round(monthlyTarget / businessLines.length);
    const next: Record<string, number> = {};
    businessLines.forEach((l) => {
      next[l.id] = perLine;
    });
    setLineGoals(next);
    setSavedOk(false);
  };

  // Real progress against actual invoices
  const progress = useMemo(() => {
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

    let monthRev = 0;
    let quarterRev = 0;
    let yearRev = 0;

    validInvoices.forEach((inv) => {
      const d = getInvoiceGoalDate(inv);
      if (!d || d.getFullYear() !== currentYear) return;
      const amt = Number(inv.total) || 0;
      yearRev += amt;
      if (Math.floor(d.getMonth() / 3) === currentQuarter) quarterRev += amt;
      if (d.getMonth() === currentMonth) monthRev += amt;
    });

    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
    const remainingForMonth = Math.max(0, monthlyTarget - monthRev);
    const neededPerDay = remainingForMonth / remainingDays;

    const monthPct = monthlyTarget > 0 ? Math.min(100, (monthRev / monthlyTarget) * 100) : 0;
    const quarterPct = quarterlyTarget > 0 ? Math.min(100, (quarterRev / quarterlyTarget) * 100) : 0;
    const yearPct = annualTarget > 0 ? Math.min(100, (yearRev / annualTarget) * 100) : 0;

    return {
      monthRev,
      quarterRev,
      yearRev,
      quarterLabel,
      remainingDays,
      remainingForMonth,
      neededPerDay,
      monthPct,
      quarterPct,
      yearPct,
      weeklyPace: monthlyTarget / 4.33,
      dailyPace: monthlyTarget / 22,
    };
  }, [invoices, monthlyTarget, quarterlyTarget, annualTarget]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const goalConfig: BusinessGoalConfig = {
        periodMode,
        sidebarDisplayPeriod,
        monthlyTarget: Math.round(monthlyTarget),
        quarterlyTarget: Math.round(quarterlyTarget),
        annualTarget: Math.round(annualTarget),
        year: new Date().getFullYear(),
        focusNote: focusNote.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };

      await onUpdateProfile({
        ...currentUser,
        goalConfig,
      });

      // Also persist any changed business line monthly goals
      if (salesChannelsEnabled && onSaveBusinessLine && businessLines.length > 0) {
        for (const line of businessLines) {
          const newGoal = Number(lineGoals[line.id]) || 0;
          if ((line.monthlyGoal || 0) !== newGoal) {
            await onSaveBusinessLine({
              ...line,
              monthlyGoal: newGoal > 0 ? newGoal : undefined,
            });
          }
        }
      }

      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-[#1c2938] rounded-[2.5rem] md:rounded-[3rem] p-6 md:p-10 shadow-2xl animate-in slide-in-from-top-6 relative overflow-hidden text-white">
      {/* Glow Effects matching Cost Simulator */}
      <div className="absolute top-0 right-0 w-[480px] h-[480px] bg-[#27bea5] rounded-full blur-[130px] opacity-15 pointer-events-none -translate-y-1/2 translate-x-1/2" />
      <div className="absolute bottom-0 left-0 w-[340px] h-[340px] bg-blue-600 rounded-full blur-[110px] opacity-15 pointer-events-none translate-y-1/2 -translate-x-1/2" />

      {onClose && (
        <button
          onClick={onClose}
          className="absolute top-6 right-6 z-20 p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
          title="Ocultar Simulador de Metas"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* LEFT COLUMN: GOAL INPUTS & BUSINESS LINES */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 bg-[#27bea5] rounded-xl text-white shadow-lg shadow-teal-500/20">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-2xl font-bold tracking-tight">Simulador de Metas</h3>
                <p className="text-xs text-slate-400">
                  Define tu meta mensual, trimestral, anual o mixta y distribúyela automáticamente.
                </p>
              </div>
            </div>
          </div>

          {/* PERIOD MODE SELECTOR */}
          <div className="bg-white/5 p-1.5 rounded-2xl border border-white/10 grid grid-cols-4 gap-1">
            {([
              { id: 'MONTHLY', label: 'Mensual' },
              { id: 'QUARTERLY', label: 'Trimestral' },
              { id: 'ANNUAL', label: 'Anual' },
              { id: 'MIXED', label: 'Mixto' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeSwitch(m.id)}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                  periodMode === m.id
                    ? 'bg-[#27bea5] text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* TARGET INPUTS */}
          {periodMode === 'MIXED' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Meta Mensual</label>
                <div className="relative">
                  <DollarSign className="absolute left-3.5 top-3.5 w-4 h-4 text-[#27bea5]" />
                  <input
                    type="number"
                    value={monthlyTarget || ''}
                    onChange={(e) => handleMonthlyChange(Number(e.target.value))}
                    className="w-full pl-9 p-3 rounded-2xl bg-white/5 border border-white/10 focus:bg-white/10 focus:border-[#27bea5] outline-none text-lg font-bold text-white"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Meta Trimestral</label>
                <div className="relative">
                  <DollarSign className="absolute left-3.5 top-3.5 w-4 h-4 text-blue-400" />
                  <input
                    type="number"
                    value={quarterlyTarget || ''}
                    onChange={(e) => handleQuarterlyChange(Number(e.target.value))}
                    className="w-full pl-9 p-3 rounded-2xl bg-white/5 border border-white/10 focus:bg-white/10 focus:border-blue-400 outline-none text-lg font-bold text-white"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Meta Anual</label>
                <div className="relative">
                  <DollarSign className="absolute left-3.5 top-3.5 w-4 h-4 text-amber-400" />
                  <input
                    type="number"
                    value={annualTarget || ''}
                    onChange={(e) => handleAnnualChange(Number(e.target.value))}
                    className="w-full pl-9 p-3 rounded-2xl bg-white/5 border border-white/10 focus:bg-white/10 focus:border-amber-400 outline-none text-lg font-bold text-white"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">
                  {periodMode === 'MONTHLY'
                    ? 'Meta de Facturación Mensual'
                    : periodMode === 'QUARTERLY'
                    ? 'Meta de Facturación Trimestral'
                    : 'Meta de Facturación Anual'}
                </label>
                <div className="relative group">
                  <DollarSign className="absolute left-4 top-4 w-5 h-5 text-[#27bea5]" />
                  <input
                    type="number"
                    value={
                      periodMode === 'MONTHLY'
                        ? monthlyTarget || ''
                        : periodMode === 'QUARTERLY'
                        ? quarterlyTarget || ''
                        : annualTarget || ''
                    }
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (periodMode === 'MONTHLY') handleMonthlyChange(v);
                      else if (periodMode === 'QUARTERLY') handleQuarterlyChange(v);
                      else handleAnnualChange(v);
                    }}
                    className="w-full pl-12 p-4 rounded-2xl bg-white/5 border border-white/10 focus:bg-white/10 focus:border-[#27bea5] focus:ring-1 focus:ring-[#27bea5] outline-none text-2xl font-bold text-white transition-all"
                  />
                </div>
              </div>

              {/* AUTO-DISTRIBUTED BREAKDOWN PILLS */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Diario (hábil)</span>
                  <span className="text-base font-black text-white">
                    {currencySymbol}{Math.round(progress.dailyPace).toLocaleString()}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Semanal</span>
                  <span className="text-base font-black text-white">
                    {currencySymbol}{Math.round(progress.weeklyPace).toLocaleString()}
                  </span>
                </div>
                <div className={`p-3 rounded-2xl border ${periodMode === 'MONTHLY' ? 'bg-[#27bea5]/15 border-[#27bea5]/40' : 'bg-white/5 border-white/10'}`}>
                  <span className="block text-[10px] font-bold text-slate-300 uppercase">Mensual</span>
                  <span className="text-base font-black text-white">
                    {currencySymbol}{monthlyTarget.toLocaleString()}
                  </span>
                </div>
                <div className={`p-3 rounded-2xl border ${periodMode === 'ANNUAL' ? 'bg-[#27bea5]/15 border-[#27bea5]/40' : 'bg-white/5 border-white/10'}`}>
                  <span className="block text-[10px] font-bold text-slate-300 uppercase">
                    {periodMode === 'ANNUAL' ? 'Trimestral' : 'Anual'}
                  </span>
                  <span className="text-base font-black text-white">
                    {currencySymbol}{(periodMode === 'ANNUAL' ? quarterlyTarget : annualTarget).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* FOCUS / MOTIVATION NOTE + SIDEBAR PIN DISPLAY */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1.5">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider ml-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#27bea5]" /> Enfoque de esta Meta (Opcional)
              </label>
              <input
                type="text"
                value={focusNote}
                onChange={(e) => { setFocusNote(e.target.value); setSavedOk(false); }}
                placeholder="Ej: Escalar clientes recurrentes y duplicar ventas con partners..."
                className="w-full px-4 py-3 rounded-2xl bg-white/5 border border-white/10 focus:bg-white/10 focus:border-[#27bea5] outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="sm:col-span-5 space-y-1.5">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider ml-1">
                Meta fija en el Menú
              </label>
              <select
                value={sidebarDisplayPeriod}
                onChange={(e) => { setSidebarDisplayPeriod(e.target.value as GoalSidebarDisplay); setSavedOk(false); }}
                className="w-full px-3.5 py-3 rounded-2xl bg-white/5 border border-white/10 focus:bg-[#1c2938] focus:border-[#27bea5] outline-none text-xs font-bold text-white"
              >
                <option value="AUTO" className="bg-[#1c2938]">Automático (según modalidad)</option>
                <option value="MONTHLY" className="bg-[#1c2938]">Mostrar Meta Mensual</option>
                <option value="QUARTERLY" className="bg-[#1c2938]">Mostrar Meta Trimestral</option>
                <option value="ANNUAL" className="bg-[#1c2938]">Mostrar Meta Anual</option>
                <option value="MIXED" className="bg-[#1c2938]">Mostrar Mixto (Mes · Trim · Año)</option>
              </select>
            </div>
          </div>

          {/* BUSINESS LINES GOAL DISTRIBUTION (WHEN ENABLED & LINES EXIST) */}
          {salesChannelsEnabled && businessLines.length > 0 && (
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#27bea5]" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Metas por Línea de Negocio ({linePeriodLabel.replace('/', '')})
                  </h4>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDistributeEvenlyToLines}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-200 flex items-center gap-1 transition-colors"
                    title="Repartir meta global en partes iguales"
                  >
                    <Split className="w-3 h-3" /> Repartir igual
                  </button>
                  {totalLinesMonthly > 0 && (
                    <button
                      type="button"
                      onClick={handleMatchGlobalToLines}
                      className="px-2.5 py-1 rounded-lg bg-[#27bea5]/20 hover:bg-[#27bea5]/30 text-[10px] font-bold text-[#27bea5] flex items-center gap-1 transition-colors"
                      title="Ajustar meta global a la suma de tus líneas"
                    >
                      <Equal className="w-3 h-3" /> Igualar global
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                {businessLines.map((line) => {
                  const mGoal = Number(lineGoals[line.id]) || 0;
                  const displayVal = Math.round(mGoal * linePeriodMultiplier);
                  const pctOfGlobal = monthlyTarget > 0 ? Math.round((mGoal / monthlyTarget) * 100) : 0;

                  return (
                    <div key={line.id} className="flex items-center justify-between gap-3 bg-white/5 px-3.5 py-2.5 rounded-xl border border-white/5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: line.color }} />
                        <span className="text-xs font-bold text-white truncate">{line.name}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">{pctOfGlobal}%</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="text-xs text-slate-400">{currencySymbol}</span>
                        <input
                          type="number"
                          value={displayVal || ''}
                          onChange={(e) => {
                            const entered = Math.max(0, Number(e.target.value) || 0);
                            const asMonthly = Math.round(entered / linePeriodMultiplier);
                            setLineGoals((prev) => ({ ...prev, [line.id]: asMonthly }));
                            setSavedOk(false);
                          }}
                          placeholder="0"
                          className="w-24 px-2.5 py-1.5 rounded-lg bg-black/25 border border-white/10 focus:border-[#27bea5] outline-none text-xs font-bold text-white text-right"
                        />
                        <span className="text-[10px] text-slate-400 w-8">{linePeriodLabel}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] pt-2 border-t border-white/10">
                <span className="text-slate-400">Suma de líneas ({linePeriodLabel.replace('/', '')}):</span>
                <span className={`font-bold ${Math.round(totalLinesMonthly) === Math.round(monthlyTarget) ? 'text-[#27bea5]' : 'text-amber-300'}`}>
                  {currencySymbol}{Math.round(totalLinesMonthly * linePeriodMultiplier).toLocaleString()}
                  {monthlyTarget > 0 && ` (${Math.round((totalLinesMonthly / monthlyTarget) * 100)}% de tu meta)`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: WHITE HIGH-CONTRAST RESULT CARD (Exact Cost Simulator Signature) */}
        <div className="lg:col-span-5 bg-white text-[#1c2938] rounded-[2.5rem] p-7 md:p-8 shadow-2xl flex flex-col justify-between relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-white to-slate-50 opacity-70 pointer-events-none" />
          <div className="relative z-10 space-y-6">
            <div className="text-center">
              <div className="w-14 h-14 bg-[#1c2938] rounded-full flex items-center justify-center mb-4 text-white shadow-xl mx-auto">
                {progress.monthPct >= 100 ? (
                  <Flame className="w-7 h-7 text-amber-400" />
                ) : (
                  <Target className="w-7 h-7 text-[#27bea5]" />
                )}
              </div>
              <p className="text-slate-400 font-bold uppercase tracking-widest text-[11px] mb-1">
                {progress.monthPct >= 100 ? '¡Meta del Mes Lograda!' : 'Ritmo Necesario Hoy'}
              </p>
              <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-[#1c2938]">
                <span className="text-2xl align-top opacity-40 mr-0.5">{currencySymbol}</span>
                {progress.monthPct >= 100
                  ? Math.round(progress.monthRev).toLocaleString()
                  : Math.round(progress.neededPerDay).toLocaleString()}
                {progress.monthPct < 100 && (
                  <span className="text-base text-slate-400 font-semibold ml-1">/día</span>
                )}
              </h2>
              <p className="text-xs text-slate-500 mt-1.5">
                {progress.monthPct >= 100
                  ? `Superaste tu meta mensual por ${currencySymbol}${Math.round(progress.monthRev - monthlyTarget).toLocaleString()}`
                  : `Te faltan ${currencySymbol}${Math.round(progress.remainingForMonth).toLocaleString()} en los próximos ${progress.remainingDays} días`}
              </p>
            </div>

            {/* 3 HORIZON PROGRESS BARS */}
            <div className="space-y-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-100">
              {/* MONTH */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#27bea5]" /> Mes Actual
                  </span>
                  <span className="text-[#1c2938]">
                    {currencySymbol}{Math.round(progress.monthRev).toLocaleString()} / {currencySymbol}{monthlyTarget.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#27bea5] rounded-full transition-all duration-500"
                    style={{ width: `${progress.monthPct}%` }}
                  />
                </div>
              </div>

              {/* QUARTER */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-blue-500" /> Trimestre ({progress.quarterLabel})
                  </span>
                  <span className="text-[#1c2938]">
                    {currencySymbol}{Math.round(progress.quarterRev).toLocaleString()} / {currencySymbol}{quarterlyTarget.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-500"
                    style={{ width: `${progress.quarterPct}%` }}
                  />
                </div>
              </div>

              {/* YEAR */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-amber-500" /> Año {new Date().getFullYear()}
                  </span>
                  <span className="text-[#1c2938]">
                    {currencySymbol}{Math.round(progress.yearRev).toLocaleString()} / {currencySymbol}{annualTarget.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all duration-500"
                    style={{ width: `${progress.yearPct}%` }}
                  />
                </div>
              </div>
            </div>

            {focusNote.trim() && (
              <div className="px-4 py-2.5 rounded-xl bg-[#27bea5]/10 border border-[#27bea5]/20 text-center">
                <p className="text-xs font-semibold text-[#1c2938] italic">"{focusNote.trim()}"</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={`w-full py-3.5 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg ${
                savedOk
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-[#1c2938] text-white hover:bg-[#27bea5] hover:shadow-xl'
              }`}
            >
              {savedOk ? (
                <><CheckCircle2 className="w-4 h-4" /> Meta Guardada</>
              ) : (
                <><Save className="w-4 h-4" /> {isSaving ? 'Guardando...' : 'Guardar Meta'}</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GoalSimulatorPanel;
