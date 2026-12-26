
import React, { useMemo, useState } from 'react';
import {
   Plus,
   ArrowUpRight,
   Wallet,
   Clock,
   ShieldCheck,
   WifiOff,
   ChevronRight,
   FileText,
   FileBadge,
   Sparkles,
   TrendingUp,
   MoreHorizontal,
   AlertCircle,
   Users,
   BarChart3,
   Hourglass,
   Target,
   ArrowRight,
   Eye,
   CheckCircle2,
   XCircle,
   Ban,
   Archive,
   Lightbulb,
   X,
   Layers,
   Handshake
} from 'lucide-react';
import { Invoice, AppView, UserProfile, BusinessLine, Partner, CatalogItem } from '../types';
import { computeSalesChannelAnalytics, getInvoiceGoalDate } from '../services/salesChannelsService';
import GoalSimulatorPanel from './GoalSimulatorPanel';

interface DashboardProps {
   recentInvoices: Invoice[];
   isOffline: boolean;
   pendingCount: number;
   onNewAction: () => void;
   onSelectInvoice: (invoice: Invoice) => void;
   onNavigate?: (view: AppView) => void; // Added for Mobile Nav
   currentUser: UserProfile;
   businessLines?: BusinessLine[];
   partners?: Partner[];
   catalogItems?: CatalogItem[];
   onOpenSalesReport?: () => void;
   onUpdateProfile?: (updated: UserProfile) => Promise<void>;
   onSaveBusinessLine?: (line: BusinessLine) => Promise<void>;
   initialOpenGoalSimulator?: boolean;
   onGoalSimulatorOpened?: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({
   recentInvoices,
   isOffline,
   pendingCount,
   onNewAction,
   onSelectInvoice,
   onNavigate,
   currentUser,
   businessLines = [],
   partners = [],
   catalogItems = [],
   onOpenSalesReport,
   onUpdateProfile,
   onSaveBusinessLine,
   initialOpenGoalSimulator = false,
   onGoalSimulatorOpened
}) => {
   const [activeTab, setActiveTab] = useState<'INVOICES' | 'QUOTES'>('INVOICES');
   const [isCobranzaMode, setIsCobranzaMode] = useState<boolean>(false);
   const [activeBucketId, setActiveBucketId] = useState<string | null>(null);
   const [channelPeriod, setChannelPeriod] = useState<'MONTH' | 'YEAR' | 'ALL'>('YEAR');
   const [showGoalSimulator, setShowGoalSimulator] = useState<boolean>(initialOpenGoalSimulator);

   React.useEffect(() => {
      if (initialOpenGoalSimulator) {
         setShowGoalSimulator(true);
         if (onGoalSimulatorOpened) onGoalSimulatorOpened();
      }
   }, [initialOpenGoalSimulator]);

   const salesChannelsEnabled = !!currentUser.businessModules?.salesChannelsEnabled;
   const currencySymbol = currentUser.defaultCurrency === 'EUR' ? '€' : '$';

   const channelAnalytics = useMemo(() => {
      if (!salesChannelsEnabled) return null;
      const now = new Date();
      const filtered = recentInvoices.filter(inv => {
         if (channelPeriod === 'ALL') return true;
         const d = new Date(inv.date);
         if (Number.isNaN(d.getTime())) return false;
         if (channelPeriod === 'MONTH') {
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
         }
         return d.getFullYear() === now.getFullYear();
      });
      return computeSalesChannelAnalytics(filtered, businessLines, partners, catalogItems, currencySymbol);
   }, [salesChannelsEnabled, recentInvoices, channelPeriod, businessLines, partners, catalogItems, currencySymbol]);

   const cobranzaStats = useMemo(() => {
      const pendingInvoices = recentInvoices.filter(inv =>
         inv.type === 'Invoice' &&
         (inv.status === 'Enviada' || inv.status === 'Seguimiento' || inv.status === 'Abonada' || inv.status === 'Creada')
      );

      const today = new Date();
      today.setHours(0,0,0,0);

      const buckets = {
         valido: [] as Invoice[],
         vencida1_15: [] as Invoice[],
         vencida16_30: [] as Invoice[],
         vencida31_60: [] as Invoice[],
         vencida61_90: [] as Invoice[],
         vencidaOver90: [] as Invoice[]
      };

      pendingInvoices.forEach(inv => {
         const due = inv.dueDate ? new Date(inv.dueDate) : new Date(new Date(inv.date).getTime() + 15 * 24 * 60 * 60 * 1000);
         due.setHours(0,0,0,0);
         const diffTime = today.getTime() - due.getTime();
         const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

         if (diffDays <= 0) {
            buckets.valido.push(inv);
         } else if (diffDays <= 15) {
            buckets.vencida1_15.push(inv);
         } else if (diffDays <= 30) {
            buckets.vencida16_30.push(inv);
         } else if (diffDays <= 60) {
            buckets.vencida31_60.push(inv);
         } else if (diffDays <= 90) {
            buckets.vencida61_90.push(inv);
         } else {
            buckets.vencidaOver90.push(inv);
         }
      });

      const getSum = (arr: Invoice[]) => arr.reduce((acc, curr) => acc + curr.total, 0);

      return [
         { id: 'valido', label: 'Cobro Válido', invoices: buckets.valido, amount: getSum(buckets.valido), color: 'bg-green-50 text-green-900 border-green-200 hover:bg-green-100/50' },
         { id: 'vencida1_15', label: 'Vencida 1-15 días', invoices: buckets.vencida1_15, amount: getSum(buckets.vencida1_15), color: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100/50' },
         { id: 'vencida16_30', label: 'Vencida > 15 días', invoices: buckets.vencida16_30, amount: getSum(buckets.vencida16_30), color: 'bg-orange-50 text-orange-900 border-orange-200 hover:bg-orange-100/50' },
         { id: 'vencida31_60', label: 'Vencida > 30 días', invoices: buckets.vencida31_60, amount: getSum(buckets.vencida31_60), color: 'bg-red-50 text-red-900 border-red-200 hover:bg-red-100/50' },
         { id: 'vencida61_90', label: 'Vencida > 60 días', invoices: buckets.vencida61_90, amount: getSum(buckets.vencida61_90), color: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100/50' },
         { id: 'vencidaOver90', label: 'Vencida > 90 días', invoices: buckets.vencidaOver90, amount: getSum(buckets.vencidaOver90), color: 'bg-red-100 text-red-950 border-red-300 hover:bg-red-200/50' }
      ];
   }, [recentInvoices]);

   const activeBucket = useMemo(() => {
      return cobranzaStats.find(b => b.id === activeBucketId) || null;
   }, [cobranzaStats, activeBucketId]);

   // --- REAL TIME STATS CALCULATION ---
   const stats = useMemo(() => {
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      // UPDATED: Count ALL invoices for the month (Total Volume), regardless of status
      // The user requested "sumado de los montos de todas las facturas".
      const thisMonthInvoices = recentInvoices.filter(inv => {
         if (inv.type !== 'Invoice') return false;
         const d = getInvoiceGoalDate(inv);
         if (!d) return false;
         return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
      });

      const monthlyRevenue = thisMonthInvoices.reduce((acc, curr) => acc + curr.total, 0);

      // Pending (Sent but not Paid)
      const pendingAmount = recentInvoices
         .filter(inv => inv.type === 'Invoice' && (inv.status === 'Enviada' || inv.status === 'Seguimiento' || inv.status === 'Abonada' || inv.status === 'Creada'))
         .reduce((acc, curr) => acc + curr.total, 0);

      // PIPELINE (Active Quotes: Not Accepted, Not Rejected, Not Drafts ideally for real pipeline)
      // Strictly: Sent, Viewed, Negotiation
      const pipelineAmount = recentInvoices
         .filter(inv => inv.type === 'Quote' && (inv.status === 'Enviada' || inv.status === 'Seguimiento' || inv.status === 'Negociacion'))
         .reduce((acc, curr) => acc + curr.total, 0);

      // General Quote Stats
      const quotesCount = recentInvoices.filter(inv => inv.type === 'Quote').length;
      const quotesAmount = recentInvoices
         .filter(inv => inv.type === 'Quote')
         .reduce((acc, curr) => acc + curr.total, 0);

      // Active Clients
      const uniqueClients = new Set(recentInvoices.map(i => i.clientName)).size;

      // Growth calculation (GoalConfig prioritized over legacy hourlyRateConfig)
      const monthlyTarget = currentUser.goalConfig?.monthlyTarget || currentUser.hourlyRateConfig?.targetIncome || 0;
      const quarterlyTarget = currentUser.goalConfig?.quarterlyTarget || monthlyTarget * 3;
      const annualTarget = currentUser.goalConfig?.annualTarget || monthlyTarget * 12;
      const progressPercent = monthlyTarget > 0 ? (monthlyRevenue / monthlyTarget) * 100 : 0;

      const currentQuarter = Math.floor(currentMonth / 3);
      const quarterRevenue = recentInvoices
         .filter(inv => {
            if (inv.type !== 'Invoice' || inv.status === 'Borrador' || inv.status === 'Rechazada') return false;
            const d = getInvoiceGoalDate(inv);
            return !!d && d.getFullYear() === currentYear && Math.floor(d.getMonth() / 3) === currentQuarter;
         })
         .reduce((acc, curr) => acc + curr.total, 0);

      const yearRevenue = recentInvoices
         .filter(inv => {
            if (inv.type !== 'Invoice' || inv.status === 'Borrador' || inv.status === 'Rechazada') return false;
            const d = getInvoiceGoalDate(inv);
            return !!d && d.getFullYear() === currentYear;
         })
         .reduce((acc, curr) => acc + curr.total, 0);

      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
      const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
      const remainingToTarget = Math.max(0, monthlyTarget - monthlyRevenue);
      const dailyNeeded = remainingToTarget / remainingDays;

      // --- DETAILED BREAKDOWN ---
      const invoiceStats = {
         drafts: recentInvoices.filter(i => i.type === 'Invoice' && i.status === 'Borrador').length,
         sent: recentInvoices.filter(i => i.type === 'Invoice' && i.status === 'Enviada').length,
         viewed: recentInvoices.filter(i => i.type === 'Invoice' && i.status === 'Seguimiento').length,
         partial: recentInvoices.filter(i => i.type === 'Invoice' && i.status === 'Abonada').length,
         paid: recentInvoices.filter(i => i.type === 'Invoice' && (i.status === 'Pagada' || i.status === 'Aceptada')).length,
         uncollectible: recentInvoices.filter(i => i.type === 'Invoice' && i.status === 'Incobrable').length,
         pendingSync: recentInvoices.filter(i => i.type === 'Invoice' && i.status === 'PendingSync').length
      };

      const quoteStats = {
         drafts: recentInvoices.filter(i => i.type === 'Quote' && i.status === 'Borrador').length,
         sent: recentInvoices.filter(i => i.type === 'Quote' && i.status === 'Enviada').length,
         viewed: recentInvoices.filter(i => i.type === 'Quote' && i.status === 'Seguimiento').length,
         negotiation: recentInvoices.filter(i => i.type === 'Quote' && i.status === 'Negociacion').length,
         accepted: recentInvoices.filter(i => i.type === 'Quote' && i.status === 'Aceptada').length,
         rejected: recentInvoices.filter(i => i.type === 'Quote' && i.status === 'Rechazada').length
      };

      return {
         monthlyRevenue,
         quarterRevenue,
         yearRevenue,
         pendingAmount,
         pipelineAmount, // New KPI
         quotesCount,
         quotesAmount,
         uniqueClients,
         monthlyTarget,
         quarterlyTarget,
         annualTarget,
         remainingToTarget,
         dailyNeeded,
         progressPercent,
         invoiceStats,
         quoteStats
      };
   }, [recentInvoices, currentUser.hourlyRateConfig, currentUser.goalConfig]);

   const getStatusColor = (status: string) => {
      switch (status) {
         case 'Pagada':
         case 'Aceptada': return 'bg-green-50 text-green-700';
         case 'Rechazada':
         case 'Incobrable': return 'bg-red-50 text-red-700';
         case 'Negociacion': return 'bg-purple-50 text-purple-700';
         case 'Seguimiento': return 'bg-blue-50 text-blue-700';
         case 'Abonada': return 'bg-indigo-50 text-indigo-700';
         case 'Enviada': return 'bg-sky-50 text-sky-700';
         case 'PendingSync': return 'bg-amber-50 text-amber-700';
         default: return 'bg-slate-100 text-slate-500'; // Borrador, Creada
      }
   };

   // --- MOBILE LAYOUT ---
   const renderMobileLayout = () => (
      <div className="flex flex-col h-full pt-4 pb-24 px-4 space-y-8 animate-in fade-in">
         {/* Top: Income */}
         <div className="text-center space-y-2">
            <div className="flex items-center justify-center gap-1 text-slate-500 text-sm font-medium">
               <span>Facturado este mes</span>
               <ChevronRight className="w-4 h-4 rotate-90" />
            </div>
            <h1 className="text-6xl font-black text-[#1c2938] tracking-tight">
               ${stats.monthlyRevenue.toLocaleString()}
            </h1>

            {/* Mobile Goal Progress */}
            {stats.monthlyTarget > 0 ? (
               <div className="flex justify-center items-center gap-2 pt-1">
                  <div className="w-32 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                     <div className="h-full bg-[#27bea5]" style={{ width: `${Math.min(100, stats.progressPercent)}%` }}></div>
                  </div>
                  <span className="text-xs font-bold text-slate-400">{stats.progressPercent.toFixed(0)}%</span>
               </div>
            ) : (
               <button
                  onClick={() => onNavigate && onNavigate(AppView.EXPENSES)}
                  className="text-xs font-bold text-[#27bea5] bg-[#27bea5]/10 px-3 py-1 rounded-full"
               >
                  + Definir Meta
               </button>
            )}

            <div className="pt-4">
               <button
                  onClick={() => onNavigate && onNavigate(AppView.INVOICES)}
                  className="bg-[#1c2938] text-white px-6 py-3 rounded-full text-sm font-bold shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 mx-auto"
               >
                  <FileText className="w-4 h-4" /> Ver facturas
               </button>
            </div>
         </div>

         {/* Grid: 2x2 Pastel Cards - Now Clickable Buttons */}
         <div className="grid grid-cols-2 gap-4">
            {/* Card 1: Revenue (Green) -> Invoices */}
            <button
               onClick={() => onNavigate && onNavigate(AppView.INVOICES)}
               className="bg-[#ecfccb] p-5 rounded-[2rem] flex flex-col justify-between h-40 shadow-sm relative overflow-hidden text-left active:scale-95 transition-transform"
            >
               <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/30 rounded-full"></div>
               <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center text-[#1c2938] shadow-sm mb-2 relative z-10">
                  <Wallet className="w-5 h-5" />
               </div>
               <div className="relative z-10">
                  <p className="text-2xl font-black text-[#1c2938]">${stats.monthlyRevenue.toLocaleString()}</p>
                  <p className="text-xs font-bold text-slate-700 mt-1">Total Facturado</p>
               </div>
            </button>

            {/* Card 2: Pending (Yellow) -> Invoices */}
            <button
               onClick={() => onNavigate && onNavigate(AppView.INVOICES)}
               className="bg-[#fef9c3] p-5 rounded-[2rem] flex flex-col justify-between h-40 shadow-sm relative overflow-hidden text-left active:scale-95 transition-transform"
            >
               <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/30 rounded-full"></div>
               <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center text-[#1c2938] shadow-sm mb-2 relative z-10">
                  <Hourglass className="w-5 h-5" />
               </div>
               <div className="relative z-10">
                  <p className="text-2xl font-black text-[#1c2938]">${stats.pendingAmount.toLocaleString()}</p>
                  <p className="text-xs font-bold text-slate-700 mt-1">Pendientes</p>
               </div>
            </button>

            {/* Card 3: Pipeline (Blue) -> Invoices/Quotes */}
            <button
               onClick={() => onNavigate && onNavigate(AppView.INVOICES)}
               className="bg-[#dbeafe] p-5 rounded-[2rem] flex flex-col justify-between h-40 shadow-sm relative overflow-hidden text-left active:scale-95 transition-transform"
            >
               <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/30 rounded-full"></div>
               <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center text-[#1c2938] shadow-sm mb-2 relative z-10">
                  <BarChart3 className="w-5 h-5" />
               </div>
               <div className="relative z-10">
                  <p className="text-2xl font-black text-[#1c2938]">${stats.pipelineAmount.toLocaleString()}</p>
                  <p className="text-xs font-bold text-slate-700 mt-1">Pipeline Activo</p>
               </div>
            </button>

            {/* Card 4: Clients (Purple) -> Clients */}
            <button
               onClick={() => onNavigate && onNavigate(AppView.CLIENTS)}
               className="bg-[#f3e8ff] p-5 rounded-[2rem] flex flex-col justify-between h-40 shadow-sm relative overflow-hidden text-left active:scale-95 transition-transform"
            >
               <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/30 rounded-full"></div>
               <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center text-[#1c2938] shadow-sm mb-2 relative z-10">
                  <Users className="w-5 h-5" />
               </div>
               <div className="relative z-10">
                  <p className="text-2xl font-black text-[#1c2938]">{stats.uniqueClients}</p>
                  <p className="text-xs font-bold text-slate-700 mt-1">Clientes activos</p>
               </div>
            </button>
         </div>

         {/* Bottom Button */}
         <div>
            <button
               onClick={() => onNavigate && onNavigate(AppView.REPORTS)}
               className="w-full bg-white border border-slate-200 text-[#1c2938] py-4 rounded-2xl font-bold shadow-sm hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 active:scale-95"
            >
               <BarChart3 className="w-5 h-5" /> Ver reportes completos
            </button>
         </div>
      </div>
   );

   return (
      <>
         {/* MOBILE VIEW */}
         <div className="md:hidden block h-full">
            {renderMobileLayout()}
         </div>

         {/* DESKTOP VIEW */}
         <div className="hidden md:block max-w-7xl mx-auto space-y-8 animate-in fade-in pb-12">

            {/* 1. HEADER & GREETING */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
               <div>
                  <div className="flex items-center gap-2 mb-2">
                     <span className="bg-slate-100 text-slate-500 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#27bea5]" />
                        {new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
                     </span>
                  </div>
                  <h1 className="text-4xl font-bold text-[#1c2938] tracking-tight">
                     Hola, {currentUser.name} <span className="inline-block animate-wave">👋</span>
                  </h1>
                  <p className="text-slate-500 text-lg font-light mt-1">
                     Hoy es un buen día para hacer crecer tu negocio.
                  </p>
               </div>

               {/* Header Actions: Goal Simulator Toggle + Offline Status */}
               <div className="flex flex-wrap items-center gap-3">
                  {onUpdateProfile && (
                     <button
                        type="button"
                        onClick={() => setShowGoalSimulator(prev => !prev)}
                        className={`px-5 py-3 rounded-2xl font-bold text-sm transition-all flex items-center gap-2.5 shadow-sm border ${
                           showGoalSimulator
                              ? 'bg-[#1c2938] text-white border-[#1c2938] shadow-lg'
                              : 'bg-white text-[#1c2938] border-slate-200 hover:border-[#27bea5] hover:text-[#27bea5]'
                        }`}
                     >
                        <Target className={`w-4 h-4 ${showGoalSimulator ? 'text-[#27bea5]' : ''}`} />
                        <span>{showGoalSimulator ? 'Ocultar Metas' : stats.monthlyTarget > 0 ? 'Simulador de Metas' : 'Definir Meta'}</span>
                     </button>
                  )}

                  {isOffline && (
                     <div className="bg-amber-50 border border-amber-100 px-6 py-3 rounded-2xl flex items-center gap-4 animate-in slide-in-from-right shadow-sm">
                        <div className="bg-amber-100 p-2 rounded-xl text-amber-600">
                           <WifiOff className="w-5 h-5" />
                        </div>
                        <div>
                           <p className="font-bold text-[#1c2938] text-sm">Modo Búnker Activo</p>
                           <p className="text-xs text-slate-500">
                              {pendingCount > 0 ? `${pendingCount} cambios guardados en bóveda local.` : 'Tus datos están seguros offline.'}
                           </p>
                        </div>
                     </div>
                  )}
               </div>
            </div>

            {/* COLLAPSIBLE GOAL SIMULATOR (Same visual signature as Simulador de Costos) */}
            {showGoalSimulator && onUpdateProfile && (
               <GoalSimulatorPanel
                  currentUser={currentUser}
                  invoices={recentInvoices}
                  businessLines={businessLines}
                  salesChannelsEnabled={salesChannelsEnabled}
                  currencySymbol={currencySymbol}
                  onUpdateProfile={onUpdateProfile}
                  onSaveBusinessLine={onSaveBusinessLine}
                  onClose={() => setShowGoalSimulator(false)}
               />
            )}

            {/* 2. BENTO GRID HERO SECTION */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 h-auto lg:h-96">

               {/* CARD 1: Monthly Revenue (Dynamic Target) - HERO */}
               <div className="col-span-1 md:col-span-2 lg:col-span-2 bg-[#1c2938] rounded-[2.5rem] p-8 md:p-10 text-white relative overflow-hidden group shadow-2xl flex flex-col justify-between">
                  {/* Abstract Background */}
                  <div className="absolute top-0 right-0 w-96 h-96 bg-[#27bea5] rounded-full blur-[100px] opacity-10 group-hover:opacity-20 transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>
                  <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-600 rounded-full blur-[80px] opacity-10 translate-y-1/2 -translate-x-1/2 pointer-events-none"></div>

                  <div className="relative z-10 flex flex-col h-full justify-between">
                     <div className="flex justify-between items-start">
                        <div className="p-4 bg-white/10 rounded-2xl backdrop-blur-md">
                           <Wallet className="w-8 h-8 text-[#27bea5]" />
                        </div>
                        {stats.monthlyTarget > 0 ? (
                           <div className="flex items-center gap-2 bg-green-500/20 px-4 py-2 rounded-full border border-green-500/20 backdrop-blur-sm">
                              <TrendingUp className="w-4 h-4 text-green-400" />
                              <span className="text-sm font-bold text-green-400">
                                 {stats.progressPercent >= 100 ? '¡Meta Superada!' : 'En Camino'}
                              </span>
                           </div>
                        ) : (
                           <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-full border border-white/10">
                              <Target className="w-4 h-4 text-slate-300" />
                              <span className="text-sm font-bold text-slate-300">Sin Meta Definida</span>
                           </div>
                        )}
                     </div>

                     <div className="mt-4">
                        <p className="text-slate-400 text-lg font-medium mb-1 flex items-center gap-2">
                           Facturado este mes
                           {stats.progressPercent > 0 && (
                              <span className="text-xs font-bold text-[#27bea5] bg-[#27bea5]/10 px-2 py-0.5 rounded-lg border border-[#27bea5]/20">
                                 {stats.progressPercent.toFixed(0)}% Completado
                              </span>
                           )}
                        </p>
                        <h2 className="text-6xl lg:text-7xl font-black tracking-tighter text-white drop-shadow-sm">
                           ${stats.monthlyRevenue.toLocaleString()}
                        </h2>

                        {/* Hero Progress Bar */}
                        <div className="mt-8 relative">
                           <div className="h-4 w-full bg-slate-800/50 rounded-full overflow-hidden border border-white/5">
                              <div
                                 className="h-full bg-gradient-to-r from-[#27bea5] to-teal-400 rounded-full shadow-[0_0_20px_rgba(39,190,165,0.6)] transition-all duration-1000 ease-out relative"
                                 style={{ width: `${Math.min(100, Math.max(stats.monthlyTarget > 0 ? 5 : 0, stats.progressPercent))}%` }}
                              >
                                 <div className="absolute inset-0 bg-white/20 animate-pulse-slow"></div>
                              </div>
                           </div>
                           {/* Tick marks or labels */}
                           {stats.monthlyTarget > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs sm:text-sm font-medium text-slate-400">
                                 <span>
                                    {stats.progressPercent >= 100
                                       ? '¡Objetivo mensual cumplido!'
                                       : `Faltan ${currencySymbol}${Math.round(stats.remainingToTarget).toLocaleString()} (${currencySymbol}${Math.round(stats.dailyNeeded).toLocaleString()}/día)`}
                                 </span>
                                 <button
                                    type="button"
                                    onClick={() => setShowGoalSimulator(true)}
                                    className="text-slate-300 hover:text-[#27bea5] transition-colors font-bold"
                                 >
                                    Meta: {currencySymbol}{stats.monthlyTarget.toLocaleString()} · Anual: {currencySymbol}{stats.annualTarget.toLocaleString()}
                                 </button>
                              </div>
                           )}
                        </div>

                        {/* CTA if no goal */}
                        {stats.monthlyTarget <= 0 && (
                           <div className="mt-4">
                              <button
                                 onClick={() => setShowGoalSimulator(true)}
                                 className="text-sm text-[#27bea5] font-bold hover:text-white hover:underline transition-colors flex items-center gap-1"
                              >
                                 + Definir Meta (Mensual, Trimestral o Anual) para visualizar progreso
                              </button>
                           </div>
                        )}
                     </div>
                  </div>
               </div>

               {/* CARD 2: Primary Action */}
               <button
                  onClick={onNewAction}
                  className="col-span-1 md:col-span-1 lg:col-span-1 bg-gradient-to-br from-[#27bea5] to-[#20a08a] rounded-[2.5rem] p-8 text-white relative overflow-hidden shadow-xl shadow-teal-200/50 group hover:-translate-y-1 transition-all duration-300 active:translate-y-0 active:scale-95 text-left h-full"
               >
                  <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
                  <div className="absolute bottom-0 right-0 w-40 h-40 bg-white rounded-full blur-[60px] opacity-20 translate-y-1/2 translate-x-1/2 group-hover:opacity-30 transition-opacity"></div>

                  <div className="relative z-10 flex flex-col h-full justify-between items-start">
                     <div className="p-4 bg-white/20 rounded-2xl backdrop-blur-md group-hover:rotate-90 transition-transform duration-500">
                        <Plus className="w-8 h-8 text-white" />
                     </div>
                     <div>
                        <h2 className="text-3xl font-bold mb-2">Crear Nuevo</h2>
                        <p className="text-teal-50 text-sm font-medium opacity-90">
                           Factura, Cotización o Gasto. <br /> La IA te ayuda.
                        </p>
                     </div>
                     <div className="self-end bg-white/20 p-2 rounded-full">
                        <ArrowUpRight className="w-6 h-6" />
                     </div>
                  </div>
               </button>

               {/* CARD 3: TABBED STATUS (Clean & Emotional) */}
               <div className="col-span-1 md:col-span-1 lg:col-span-1 bg-white rounded-[2.5rem] p-6 border border-slate-50 shadow-sm flex flex-col relative overflow-hidden h-full">

                  {/* Card Header with Title and Toggle */}
                  <div className="flex items-center justify-between mb-4">
                     <h3 className="text-sm font-bold text-[#1c2938] uppercase tracking-wider flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-400" />
                        {isCobranzaMode ? 'Cobranza' : 'Estado'}
                     </h3>
                     
                     <div className="flex items-center gap-2">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Modo Cobranza</span>
                        <button
                           onClick={() => setIsCobranzaMode(!isCobranzaMode)}
                           className={`w-9 h-5 rounded-full relative transition-colors duration-200 focus:outline-none ${isCobranzaMode ? 'bg-[#27bea5]' : 'bg-slate-200'}`}
                        >
                           <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${isCobranzaMode ? 'translate-x-4' : ''}`} />
                        </button>
                     </div>
                  </div>

                  {/* Tab Switcher (Only visible when NOT in cobranza mode) */}
                  {!isCobranzaMode && (
                     <div className="mb-6">
                        <div className="bg-slate-100 p-1 rounded-xl flex items-center relative w-full">
                           <button
                              onClick={() => setActiveTab('INVOICES')}
                              className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-300 relative z-10 ${activeTab === 'INVOICES' ? 'text-[#1c2938] bg-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                           >
                              Facturas
                           </button>
                           <button
                              onClick={() => setActiveTab('QUOTES')}
                              className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-300 relative z-10 ${activeTab === 'QUOTES' ? 'text-[#1c2938] bg-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                           >
                              Cotizaciones
                           </button>
                        </div>
                     </div>
                  )}

                  {/* Content Area - Scrollable */}
                  <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 -mr-2">

                     {isCobranzaMode ? (
                        <div className="space-y-2 animate-in fade-in slide-in-from-bottom-4">
                           {cobranzaStats.map((bucket) => (
                              <button
                                 key={bucket.id}
                                 onClick={() => bucket.invoices.length > 0 && setActiveBucketId(bucket.id)}
                                 disabled={bucket.invoices.length === 0}
                                 className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all ${bucket.color} ${bucket.invoices.length === 0 ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:scale-[1.02] active:scale-95'}`}
                              >
                                 <div className="flex flex-col">
                                    <span className="text-xs font-bold">{bucket.label}</span>
                                    <span className="text-[10px] opacity-80 mt-0.5">
                                       {bucket.invoices.length} {bucket.invoices.length === 1 ? 'factura' : 'facturas'}
                                    </span>
                                 </div>
                                 <span className="text-sm font-black">${bucket.amount.toLocaleString()}</span>
                              </button>
                           ))}
                        </div>
                     ) : (
                        <>
                           {activeTab === 'INVOICES' && (
                              <div className="space-y-2 animate-in fade-in slide-in-from-right-8">
                                 {/* Borradores */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-slate-200 text-slate-500 rounded-lg">
                                          <FileText className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-slate-600">Borradores</span>
                                    </div>
                                    <span className="text-sm font-bold text-slate-600">{stats.invoiceStats.drafts}</span>
                                 </div>

                                 {/* Enviadas */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-blue-50 border border-blue-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-blue-100 text-blue-600 rounded-lg">
                                          <ArrowRight className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Enviadas</span>
                                    </div>
                                    <span className="text-sm font-bold text-blue-600">{stats.invoiceStats.sent}</span>
                                 </div>

                                 {/* Vistas */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-sky-50 border border-sky-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-sky-100 text-sky-600 rounded-lg">
                                          <Eye className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Vistas</span>
                                    </div>
                                    <span className="text-sm font-bold text-sky-600">{stats.invoiceStats.viewed}</span>
                                 </div>

                                 {/* Parciales */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-indigo-50 border border-indigo-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-indigo-100 text-indigo-600 rounded-lg">
                                          <Wallet className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Parciales</span>
                                    </div>
                                    <span className="text-sm font-bold text-indigo-600">{stats.invoiceStats.partial}</span>
                                 </div>

                                 {/* Pagadas */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-green-50 border border-green-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-green-100 text-green-600 rounded-lg">
                                          <CheckCircle2 className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Pagadas</span>
                                    </div>
                                    <span className="text-sm font-bold text-green-600">{stats.invoiceStats.paid}</span>
                                 </div>

                                 {/* Incobrables */}
                                 {stats.invoiceStats.uncollectible > 0 && (
                                    <div className="flex items-center justify-between p-2 rounded-xl bg-red-50 border border-red-100">
                                       <div className="flex items-center gap-3">
                                          <div className="p-1.5 bg-red-100 text-red-600 rounded-lg">
                                             <Ban className="w-4 h-4" />
                                          </div>
                                          <span className="text-sm font-bold text-[#1c2938]">Incobrables</span>
                                       </div>
                                       <span className="text-sm font-bold text-red-600">{stats.invoiceStats.uncollectible}</span>
                                    </div>
                                 )}
                              </div>
                           )}

                           {activeTab === 'QUOTES' && (
                              <div className="space-y-2 animate-in fade-in slide-in-from-right-8">
                                 {/* Pipeline Value Header inside the list */}
                                 <div className="mb-3 p-3 bg-purple-50 rounded-xl border border-purple-100 flex items-center justify-between">
                                    <span className="text-xs font-bold text-purple-800 uppercase flex items-center gap-1">
                                       <Lightbulb className="w-3 h-3" /> Pipeline
                                    </span>
                                    <span className="font-bold text-purple-700">${stats.pipelineAmount.toLocaleString()}</span>
                                 </div>

                                 {/* Borradores */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-slate-200 text-slate-500 rounded-lg">
                                          <Archive className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-slate-600">Borradores</span>
                                    </div>
                                    <span className="text-sm font-bold text-slate-600">{stats.quoteStats.drafts}</span>
                                 </div>

                                 {/* Enviadas */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-fuchsia-50 border border-fuchsia-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-fuchsia-100 text-fuchsia-600 rounded-lg">
                                          <ArrowRight className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Enviadas</span>
                                    </div>
                                    <span className="text-sm font-bold text-fuchsia-600">{stats.quoteStats.sent}</span>
                                 </div>

                                 {/* Vistas */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-sky-50 border border-sky-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-sky-100 text-sky-600 rounded-lg">
                                          <Eye className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Vistas</span>
                                    </div>
                                    <span className="text-sm font-bold text-sky-600">{stats.quoteStats.viewed}</span>
                                 </div>

                                 {/* Negociacion */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-purple-50 border border-purple-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-purple-100 text-purple-600 rounded-lg">
                                          <MoreHorizontal className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Negociación</span>
                                    </div>
                                    <span className="text-sm font-bold text-purple-600">{stats.quoteStats.negotiation}</span>
                                 </div>

                                 {/* Aceptadas */}
                                 <div className="flex items-center justify-between p-2 rounded-xl bg-green-50 border border-green-100">
                                    <div className="flex items-center gap-3">
                                       <div className="p-1.5 bg-green-100 text-green-600 rounded-lg">
                                          <CheckCircle2 className="w-4 h-4" />
                                       </div>
                                       <span className="text-sm font-bold text-[#1c2938]">Aceptadas</span>
                                    </div>
                                    <span className="text-sm font-bold text-green-600">{stats.quoteStats.accepted}</span>
                                 </div>

                                 {/* Rechazadas */}
                                 {stats.quoteStats.rejected > 0 && (
                                    <div className="flex items-center justify-between p-2 rounded-xl bg-red-50 border border-red-100">
                                       <div className="flex items-center gap-3">
                                          <div className="p-1.5 bg-red-100 text-red-600 rounded-lg">
                                             <XCircle className="w-4 h-4" />
                                          </div>
                                          <span className="text-sm font-bold text-[#1c2938]">Rechazadas</span>
                                       </div>
                                       <span className="text-sm font-bold text-red-600">{stats.quoteStats.rejected}</span>
                                    </div>
                                 )}
                              </div>
                           )}
                        </>
                     )}
                  </div>
               </div>
            </div>

            {/* OPTIONAL MODULE: BUSINESS LINES & PARTNERS REVENUE BREAKDOWN */}
            {salesChannelsEnabled && channelAnalytics && (
               <div className="space-y-4 animate-in fade-in">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2">
                     <div>
                        <h3 className="text-xl font-bold text-[#1c2938] flex items-center gap-2">
                           <Layers className="w-5 h-5 text-[#27bea5]" />
                           Tablero de Ventas: Líneas de Negocio y Partners
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                           Cómo se reparten tus ingresos netos ({currencySymbol}{channelAnalytics.totalNet.toLocaleString(undefined, { maximumFractionDigits: 0 })})
                        </p>
                     </div>

                     <div className="flex items-center gap-2">
                        <div className="flex bg-white p-1 rounded-xl border border-slate-100 shadow-sm">
                           {([
                              { id: 'MONTH', label: 'Mes' },
                              { id: 'YEAR', label: 'Año' },
                              { id: 'ALL', label: 'Todo' },
                           ] as const).map(p => (
                              <button
                                 key={p.id}
                                 onClick={() => setChannelPeriod(p.id)}
                                 className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                                    channelPeriod === p.id ? 'bg-[#1c2938] text-white' : 'text-slate-400 hover:text-[#1c2938]'
                                 }`}
                              >
                                 {p.label}
                              </button>
                           ))}
                        </div>
                        <button
                           onClick={() => (onOpenSalesReport ? onOpenSalesReport() : onNavigate && onNavigate(AppView.REPORTS))}
                           className="text-xs font-bold text-[#27bea5] hover:text-[#1c2938] px-3 py-2 rounded-xl bg-[#27bea5]/10 hover:bg-[#27bea5]/20 transition-colors flex items-center gap-1"
                        >
                           Reporte Ventas <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                     </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                     {/* CARD A: BY BUSINESS LINE */}
                     <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm flex flex-col justify-between gap-4">
                        <div className="flex items-center justify-between">
                           <h4 className="text-sm font-bold text-[#1c2938] uppercase tracking-wider flex items-center gap-2">
                              <Layers className="w-4 h-4 text-[#27bea5]" /> Por Línea de Negocio
                           </h4>
                           <button
                              onClick={() => onNavigate && onNavigate(AppView.CATALOG)}
                              className="text-[11px] font-bold text-slate-400 hover:text-[#27bea5] transition-colors"
                           >
                              Gestionar
                           </button>
                        </div>

                        {channelAnalytics.byBusinessLine.length > 0 ? (
                           <div className="space-y-4">
                              {channelAnalytics.byBusinessLine.slice(0, 5).map(line => {
                                 const goalPct = channelPeriod === 'MONTH' && line.monthlyGoal && line.monthlyGoal > 0
                                    ? Math.min(100, Math.round((line.netRevenue / line.monthlyGoal) * 100))
                                    : null;
                                 return (
                                    <div key={line.id} className="space-y-1.5">
                                       <div className="flex items-center justify-between text-xs">
                                          <span className="font-bold text-[#1c2938] flex items-center gap-2 truncate">
                                             <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: line.color }} />
                                             <span className="truncate">{line.name}</span>
                                             <span className="text-[10px] font-semibold text-slate-400">({line.invoiceCount})</span>
                                          </span>
                                          <div className="flex items-center gap-2 flex-shrink-0">
                                             <span className="font-black text-[#1c2938]">
                                                {currencySymbol}{line.netRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                             </span>
                                             <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 min-w-[44px] text-center">
                                                {line.sharePercent}%
                                             </span>
                                          </div>
                                       </div>
                                       <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                          <div
                                             className="h-full rounded-full transition-all duration-500"
                                             style={{ width: `${Math.max(line.sharePercent, line.netRevenue > 0 ? 3 : 0)}%`, backgroundColor: line.color }}
                                          />
                                       </div>
                                       {goalPct !== null && (
                                          <p className="text-[10px] text-slate-400 text-right">
                                             Meta mensual: {goalPct}% de {currencySymbol}{line.monthlyGoal!.toLocaleString()}
                                          </p>
                                       )}
                                    </div>
                                 );
                              })}
                           </div>
                        ) : (
                           <div className="py-8 text-center space-y-2">
                              <p className="text-xs text-slate-400">Crea tus líneas de negocio en Catálogo para ver su peso aquí.</p>
                              <button
                                 onClick={() => onNavigate && onNavigate(AppView.CATALOG)}
                                 className="text-xs font-bold text-[#27bea5] hover:underline"
                              >
                                 Ir a Catálogo →
                              </button>
                           </div>
                        )}
                     </div>

                     {/* CARD B: BY PARTNER */}
                     <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm flex flex-col justify-between gap-4">
                        <div className="flex items-center justify-between">
                           <h4 className="text-sm font-bold text-[#1c2938] uppercase tracking-wider flex items-center gap-2">
                              <Handshake className="w-4 h-4 text-blue-500" /> Por Partner vs Directo
                           </h4>
                           <button
                              onClick={() => onNavigate && onNavigate(AppView.PARTNERS)}
                              className="text-[11px] font-bold text-slate-400 hover:text-[#27bea5] transition-colors"
                           >
                              Gestionar
                           </button>
                        </div>

                        {/* Direct vs Partner Split Bar */}
                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                           <div className="flex justify-between text-[11px] font-bold">
                              <span className="text-[#1c2938]">Directo {channelAnalytics.directSharePercent}%</span>
                              <span className="text-[#27bea5]">Partners {channelAnalytics.partnerSharePercent}%</span>
                           </div>
                           <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden flex">
                              <div className="h-full bg-[#1c2938] transition-all duration-500" style={{ width: `${channelAnalytics.directSharePercent}%` }} />
                              <div className="h-full bg-[#27bea5] transition-all duration-500" style={{ width: `${channelAnalytics.partnerSharePercent}%` }} />
                           </div>
                        </div>

                        {channelAnalytics.byPartner.length > 0 ? (
                           <div className="space-y-3.5">
                              {channelAnalytics.byPartner.slice(0, 4).map(p => (
                                 <div key={p.id} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                       <div className="min-w-0 pr-2">
                                          <span className="font-bold text-[#1c2938] flex items-center gap-2 truncate">
                                             <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                                             <span className="truncate">{p.name}</span>
                                          </span>
                                          <span className="block text-[10px] text-slate-400 truncate pl-4">{p.dealSummary}</span>
                                       </div>
                                       <div className="flex items-center gap-2 flex-shrink-0">
                                          <span className="font-black text-[#1c2938]">
                                             {currencySymbol}{p.netRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                          </span>
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 min-w-[44px] text-center">
                                             {p.sharePercent}%
                                          </span>
                                       </div>
                                    </div>
                                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                       <div
                                          className="h-full rounded-full transition-all duration-500"
                                          style={{ width: `${Math.max(p.sharePercent, p.netRevenue > 0 ? 3 : 0)}%`, backgroundColor: p.color }}
                                       />
                                    </div>
                                 </div>
                              ))}
                           </div>
                        ) : (
                           <div className="py-6 text-center space-y-2">
                              <p className="text-xs text-slate-400">Agrega tus partners y acuerdos en Clientes → Partners.</p>
                              <button
                                 onClick={() => onNavigate && onNavigate(AppView.PARTNERS)}
                                 className="text-xs font-bold text-[#27bea5] hover:underline"
                              >
                                 Configurar Partners →
                              </button>
                           </div>
                        )}
                     </div>
                  </div>
               </div>
            )}

            {/* 3. RECENT ACTIVITY LIST (Visceral: Clean & Card-based) */}
            <div>
               <div className="flex items-center justify-between mb-6 px-2">
                  <h3 className="text-xl font-bold text-[#1c2938] flex items-center gap-2">
                     Actividad Reciente
                  </h3>
                  <button
                     onClick={() => onNavigate && onNavigate(AppView.INVOICES)}
                     className="text-[#27bea5] text-sm font-bold hover:underline"
                  >
                     Ver todo el historial
                  </button>
               </div>

               <div className="space-y-4">
                  {recentInvoices.slice(0, 5).map((inv) => (
                     <button
                        key={inv.id}
                        onClick={() => onSelectInvoice(inv)}
                        className="w-full group bg-white hover:bg-slate-50 border border-slate-50 hover:border-[#27bea5]/30 rounded-[2rem] p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:-translate-y-0.5"
                     >
                        {/* Icon Box */}
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 transition-colors ${inv.type === 'Quote'
                              ? 'bg-[#27bea5]/10 text-[#27bea5] group-hover:bg-[#27bea5] group-hover:text-white'
                              : 'bg-[#1c2938]/5 text-[#1c2938] group-hover:bg-[#1c2938] group-hover:text-white'
                           }`}>
                           {inv.type === 'Quote' ? <FileBadge className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
                        </div>

                        {/* Info */}
                        <div className="flex-1 text-left">
                           <h4 className="font-bold text-[#1c2938] text-lg group-hover:text-[#27bea5] transition-colors">
                              {inv.clientName}
                           </h4>
                           <div className="flex items-center gap-3 text-xs text-slate-500 font-medium mt-1">
                              <span>{new Date(inv.date).toLocaleDateString()}</span>
                              <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                              <span>{inv.type === 'Quote' ? 'Cotización' : 'Factura'}</span>
                           </div>
                        </div>

                        {/* Status & Amount */}
                        <div className="text-right flex flex-col items-end gap-1">
                           <span className="font-bold text-[#1c2938] text-lg tracking-tight">
                              ${inv.total.toLocaleString()}
                           </span>
                           <span className={`px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-wide ${getStatusColor(inv.status)}`}>
                              {inv.status === 'PendingSync' ? 'Cola Offline' : inv.status}
                           </span>
                        </div>

                        <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-white group-hover:text-[#27bea5] transition-colors ml-2">
                           <ChevronRight className="w-5 h-5" />
                        </div>
                     </button>
                  ))}

                  {recentInvoices.length === 0 && (
                     <div className="bg-white rounded-[2.5rem] border-2 border-dashed border-slate-100 p-12 text-center">
                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                           <ShieldCheck className="w-8 h-8" />
                        </div>
                        <h3 className="font-bold text-slate-700">Todo limpio por aquí</h3>
                        <p className="text-slate-400 text-sm mt-1">Crea tu primer documento para empezar a ver métricas.</p>
                     </div>
                  )}
               </div>
            </div>
         </div>

         {/* MODAL COBRANZA - DETALLE DE BUCKET */}
         {activeBucket && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#1c2938]/60 backdrop-blur-sm animate-in fade-in">
               <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95">
                  {/* Modal Header */}
                  <div className="p-6 md:p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                     <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-[#1c2938] text-[#27bea5] rounded-2xl flex items-center justify-center shadow-lg">
                           <Clock className="w-6 h-6" />
                        </div>
                        <div>
                           <h2 className="text-xl font-black text-[#1c2938]">{activeBucket.label}</h2>
                           <p className="text-xs md:text-sm text-slate-500 font-medium mt-0.5">
                              {activeBucket.invoices.length} {activeBucket.invoices.length === 1 ? 'factura pendiente' : 'facturas pendientes'} • Total: <span className="font-bold text-[#27bea5]">${activeBucket.amount.toLocaleString()}</span>
                           </p>
                        </div>
                     </div>
                     <button
                        onClick={() => setActiveBucketId(null)}
                        className="p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-[#1c2938] transition-colors"
                     >
                        <X className="w-5 h-5" />
                     </button>
                  </div>

                  {/* Modal Content - List of Invoices */}
                  <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-4 custom-scrollbar bg-slate-50/30">
                     {activeBucket.invoices.map((inv) => (
                        <div
                           key={inv.id}
                           onClick={() => {
                              onSelectInvoice(inv);
                              setActiveBucketId(null);
                           }}
                           className="w-full bg-white hover:bg-slate-50 border border-slate-100 hover:border-[#27bea5]/30 rounded-[1.5rem] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-200 hover:shadow-md cursor-pointer text-left group"
                        >
                           <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                 <span className="font-bold text-[#1c2938] text-base group-hover:text-[#27bea5] transition-colors">{inv.clientName}</span>
                                 <span className="font-mono text-xs text-slate-400">({inv.id})</span>
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 font-medium">
                                 <span>Emisión: {new Date(inv.date).toLocaleDateString()}</span>
                                 <span>Vencimiento: {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : 'N/A'}</span>
                              </div>
                           </div>
                           <div className="flex items-center justify-between sm:justify-end gap-4">
                              <div className="text-right">
                                 <p className="font-bold text-[#1c2938] text-base">${inv.total.toLocaleString()}</p>
                                 <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wide ${getStatusColor(inv.status)}`}>
                                    {inv.status}
                                 </span>
                              </div>
                              <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-white group-hover:text-[#27bea5] transition-colors">
                                 <ChevronRight className="w-5 h-5" />
                              </div>
                           </div>
                        </div>
                     ))}
                  </div>

                  {/* Modal Footer */}
                  <div className="p-6 md:p-8 border-t border-slate-100 bg-slate-50/50 flex justify-end">
                     <button
                        onClick={() => setActiveBucketId(null)}
                        className="px-6 py-3 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-50 transition-colors"
                     >
                        Cerrar
                     </button>
                  </div>
               </div>
            </div>
         )}
      </>
   );
};

export default Dashboard;
