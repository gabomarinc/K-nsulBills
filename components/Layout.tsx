
import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Settings,
  Building2,
  Briefcase,
  PieChart,
  ShoppingBag,
  Users,
  TrendingDown,
  ChevronLeft,
  LogOut,
  Sparkles,
  Calculator,
  Calendar,
  Handshake,
  ChevronDown,
  Target,
  Edit2
} from 'lucide-react';
import { AppView, ProfileType, UserProfile, AccountantTask, BreadcrumbItem } from '../types';
import SupportWidget from './SupportWidget';
import MobileQuickActions from './MobileQuickActions';
import { ChevronRight } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  currentProfile: UserProfile;
  onSwitchProfile: () => void;
  isOffline: boolean;
  onToggleOffline: () => void;
  pendingInvoicesCount: number;
  onLogout?: () => void;
  breadcrumbs?: BreadcrumbItem[];
  goalSidebarData?: {
    displayMode: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'MIXED';
    quarterLabel: string;
    month: { current: number; target: number; percent: number };
    quarter: { current: number; target: number; percent: number };
    year: { current: number; target: number; percent: number };
    focusNote?: string;
  };
  onOpenGoalSimulator?: () => void;
}

const Layout: React.FC<LayoutProps> = ({
  children,
  activeView,
  onNavigate,
  currentProfile,
  onSwitchProfile,
  isOffline,
  onToggleOffline,
  pendingInvoicesCount,
  onLogout,
  breadcrumbs,
  goalSidebarData,
  onOpenGoalSimulator
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const salesChannelsEnabled = !!currentProfile.businessModules?.salesChannelsEnabled;
  const isClientsSectionActive =
    activeView === AppView.CLIENTS ||
    activeView === AppView.CLIENT_DETAIL ||
    activeView === AppView.CLIENT_WIZARD ||
    activeView === AppView.PARTNERS;
  const [isClientsSubmenuOpen, setIsClientsSubmenuOpen] = useState(true);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Sidebar */}
      <aside
        className={`${isCollapsed ? 'w-20' : 'w-64'} hidden md:flex bg-white border-r border-slate-100 flex-shrink-0 flex-col transition-all duration-300 relative group/sidebar h-screen sticky top-0 z-40`}
      >
        {/* Toggle Button */}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`
            absolute -right-3.5 top-9 z-50
            bg-[#27bea5] text-white
            w-7 h-7 flex items-center justify-center
            rounded-full
            border-[3px] border-[#F8FAFC] 
            shadow-[0_4px_12px_rgba(39,190,165,0.4)]
            hover:shadow-[0_4px_20px_rgba(39,190,165,0.7)]
            hover:scale-110 active:scale-95
            transition-all duration-300 ease-out
            opacity-0 group-hover/sidebar:opacity-100
            ${isCollapsed ? 'opacity-100' : ''}
          `}
          title={isCollapsed ? "Expandir menú" : "Colapsar menú"}
        >
          <ChevronLeft className={`w-3.5 h-3.5 transition-transform duration-500 ${isCollapsed ? 'rotate-180' : ''}`} />
        </button>

        {/* Brand Header */}
        <div className={`p-6 flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'} h-24 overflow-hidden`}>
          {isCollapsed ? (
            <img
              src="https://konsul.digital/images/Konsul%20logo%20general.png"
              alt="Kônsul Icon"
              className="w-10 h-10 object-contain transition-all duration-300 animate-in fade-in"
            />
          ) : (
            <img
              src="https://konsul.digital/images/Konsul-logo-general.png"
              alt="Kônsul"
              className="h-8 object-contain transition-all duration-300 animate-in slide-in-from-left-2"
            />
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-2 mt-4 overflow-y-auto custom-scrollbar">
          <NavItem
            icon={<LayoutDashboard size={24} />}
            label="Inicio"
            isActive={activeView === AppView.DASHBOARD || activeView === AppView.WIZARD}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.DASHBOARD)}
          />
          <NavItem
            icon={<FileText size={24} />}
            label="Documentos"
            isActive={activeView === AppView.INVOICES || activeView === AppView.INVOICE_DETAIL}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.INVOICES)}
          />
          {salesChannelsEnabled ? (
            <div className="space-y-1">
              <button
                onClick={() => {
                  if (isCollapsed) {
                    onNavigate(AppView.CLIENTS);
                  } else {
                    setIsClientsSubmenuOpen(prev => !prev);
                    if (!isClientsSectionActive) onNavigate(AppView.CLIENTS);
                  }
                }}
                className={`w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} px-4 py-3.5 rounded-2xl transition-all duration-200 group relative ${isClientsSectionActive
                  ? 'bg-[#27bea5]/10 text-[#27bea5] font-bold'
                  : 'text-slate-400 hover:text-[#27bea5] hover:bg-[#27bea5]/5'
                  }`}
                title={isCollapsed ? 'Clientes y Partners' : undefined}
              >
                <div className="flex items-center gap-4">
                  <div className={`transition-transform duration-200 ${isClientsSectionActive ? 'scale-110' : 'group-hover:scale-110'}`}>
                    <Users size={24} />
                  </div>
                  {!isCollapsed && <span className="whitespace-nowrap">Clientes</span>}
                </div>
                {!isCollapsed && (
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isClientsSubmenuOpen ? 'rotate-180' : ''}`} />
                )}
              </button>

              {!isCollapsed && isClientsSubmenuOpen && (
                <div className="ml-6 pl-4 border-l-2 border-slate-100 space-y-1 animate-in fade-in slide-in-from-top-1 duration-200">
                  <button
                    onClick={() => onNavigate(AppView.CLIENTS)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      activeView === AppView.CLIENTS || activeView === AppView.CLIENT_DETAIL
                        ? 'text-[#27bea5] bg-[#27bea5]/10'
                        : 'text-slate-400 hover:text-[#1c2938] hover:bg-slate-50'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Directorio
                  </button>
                  <button
                    onClick={() => onNavigate(AppView.PARTNERS)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      activeView === AppView.PARTNERS
                        ? 'text-[#27bea5] bg-[#27bea5]/10'
                        : 'text-slate-400 hover:text-[#1c2938] hover:bg-slate-50'
                    }`}
                  >
                    <Handshake className="w-3.5 h-3.5" />
                    Partners
                  </button>
                </div>
              )}
            </div>
          ) : (
            <NavItem
              icon={<Users size={24} />}
              label="Clientes"
              isActive={activeView === AppView.CLIENTS}
              isCollapsed={isCollapsed}
              onClick={() => onNavigate(AppView.CLIENTS)}
            />
          )}
          <NavItem
            icon={<TrendingDown size={24} />}
            label="Gastos"
            isActive={activeView === AppView.EXPENSES}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.EXPENSES)}
          />
          <NavItem
            icon={<ShoppingBag size={24} />}
            label="Catálogo"
            isActive={activeView === AppView.CATALOG}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.CATALOG)}
          />
          <NavItem
            icon={<PieChart size={24} />}
            label="Reportes"
            isActive={activeView === AppView.REPORTS}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.REPORTS)}
          />
          <NavItem
            icon={<Target size={24} />}
            label="Metas"
            isActive={activeView === AppView.GOALS}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.GOALS)}
          />
          <NavItem
            icon={<Settings size={24} />}
            label="Ajustes"
            isActive={activeView === AppView.SETTINGS}
            isCollapsed={isCollapsed}
            onClick={() => onNavigate(AppView.SETTINGS)}
          />

          {/* Accountant Specific Items */}
          {currentProfile.isAccountant && (
            <>
              <div className="pt-4 pb-2">
                <p className={`text-[10px] font-bold text-slate-300 uppercase tracking-[0.2em] ${isCollapsed ? 'hidden' : 'block px-4'}`}>Herramientas</p>
              </div>
              <NavItem
                icon={<Sparkles size={24} />}
                label="Gestor IA"
                isActive={activeView === AppView.AI_TASKS}
                isCollapsed={isCollapsed}
                onClick={() => onNavigate(AppView.AI_TASKS)}
              />
              <NavItem
                icon={<Calculator size={24} />}
                label="Liquidadores"
                isActive={activeView === AppView.FISCAL_CALCULATORS}
                isCollapsed={isCollapsed}
                onClick={() => onNavigate(AppView.FISCAL_CALCULATORS)}
              />
              <NavItem
                icon={<Calendar size={24} />}
                label="Calendario"
                isActive={activeView === AppView.TAX_CALENDAR}
                isCollapsed={isCollapsed}
                onClick={() => onNavigate(AppView.TAX_CALENDAR)}
              />
            </>
          )}
        </nav>

        {/* Profile & Footer */}
        <div className="p-4 border-t border-slate-50 space-y-3">

          {/* PERSISTENT ADAPTIVE GOAL REMINDER WIDGET */}
          {goalSidebarData && (goalSidebarData.month.target > 0 || goalSidebarData.quarter.target > 0 || goalSidebarData.year.target > 0) && (() => {
            const sym = currentProfile.defaultCurrency === 'EUR' ? '€' : '$';
            const mode = goalSidebarData.displayMode;
            const activeMetric =
              mode === 'ANNUAL'
                ? { label: `Meta ${new Date().getFullYear()}`, ...goalSidebarData.year }
                : mode === 'QUARTERLY'
                ? { label: `Meta ${goalSidebarData.quarterLabel}`, ...goalSidebarData.quarter }
                : { label: 'Meta del Mes', ...goalSidebarData.month };

            return (
              <button
                type="button"
                onClick={onOpenGoalSimulator || (() => onNavigate(AppView.GOALS))}
                title="Haz clic para ver o editar tu meta"
                className={`w-full text-left rounded-2xl border border-[#27bea5]/25 bg-gradient-to-br from-[#1c2938] to-slate-800 text-white transition-all hover:shadow-md hover:-translate-y-0.5 group/goal ${
                  isCollapsed ? 'p-2.5 flex flex-col items-center justify-center gap-1' : 'p-3.5 space-y-2'
                }`}
              >
                {isCollapsed ? (
                  <>
                    <Target className="w-4 h-4 text-[#27bea5]" />
                    <span className="text-[10px] font-black text-[#27bea5]">
                      {Math.min(999, Math.round(activeMetric.percent))}%
                    </span>
                  </>
                ) : mode === 'MIXED' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-[#27bea5]" /> Metas Mixtas
                      </span>
                      <Edit2 className="w-3 h-3 text-slate-400 group-hover/goal:text-[#27bea5] transition-colors" />
                    </div>
                    <div className="space-y-1.5">
                      {[
                        { tag: 'Mes', pct: goalSidebarData.month.percent, color: '#27bea5' },
                        { tag: goalSidebarData.quarterLabel, pct: goalSidebarData.quarter.percent, color: '#3b82f6' },
                        { tag: 'Año', pct: goalSidebarData.year.percent, color: '#f59e0b' },
                      ].map((row) => (
                        <div key={row.tag} className="space-y-0.5">
                          <div className="flex justify-between text-[10px] font-bold">
                            <span className="text-slate-300">{row.tag}</span>
                            <span className="text-white">{Math.round(row.pct)}%</span>
                          </div>
                          <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, row.pct)}%`, backgroundColor: row.color }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-[#27bea5]" /> {activeMetric.label}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-[#27bea5]">
                          {Math.round(activeMetric.percent)}%
                        </span>
                        <Edit2 className="w-3 h-3 text-slate-400 group-hover/goal:text-[#27bea5] transition-colors" />
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#27bea5] rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, activeMetric.percent)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span className="font-bold text-white">
                        {sym}{Math.round(activeMetric.current).toLocaleString()}
                      </span>
                      <span>
                        de {sym}{Math.round(activeMetric.target).toLocaleString()}
                      </span>
                    </div>
                  </>
                )}
              </button>
            );
          })()}

          <div className={`w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'} gap-3 p-2 rounded-xl border border-slate-100 bg-slate-50/50`}>
            <div className="w-9 h-9 rounded-full bg-white text-slate-500 flex items-center justify-center flex-shrink-0 shadow-sm">
              {currentProfile.type === ProfileType.COMPANY ? <Building2 size={16} /> : <Briefcase size={16} />}
            </div>
            {!isCollapsed && (
              <div className="text-left min-w-0 flex-1 animate-in fade-in">
                <p className="text-xs font-bold text-[#1c2938] truncate">{currentProfile.name}</p>
                <p className="text-[10px] text-slate-400 truncate capitalize">{currentProfile.type}</p>
              </div>
            )}
          </div>

          {/* LOGOUT BUTTON */}
          {onLogout && (
            <button
              onClick={onLogout}
              className={`w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'} gap-3 p-3 rounded-xl text-rose-500 hover:bg-rose-50 transition-colors`}
              title="Cerrar Sesión"
            >
              <LogOut size={20} />
              {!isCollapsed && <span className="text-xs font-bold animate-in fade-in">Salir</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12 custom-scrollbar flex flex-col items-center">
          <div className="w-full max-w-screen-xl">
            {/* BREADCRUMBS BAR */}
            {breadcrumbs && breadcrumbs.length > 0 && (
              <div className="flex items-center gap-2 mb-8 text-[10px] font-bold uppercase tracking-widest animate-in slide-in-from-top-2 duration-500">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={idx}>
                    <button 
                      onClick={() => onNavigate(crumb.view)}
                      className={`flex items-center gap-2 transition-all hover:scale-105 active:scale-95 ${idx === breadcrumbs.length - 1 ? 'text-[#1c2938]' : 'text-slate-400 hover:text-[#27bea5]'}`}
                    >
                      {crumb.icon}
                      {crumb.label}
                    </button>
                    {idx < breadcrumbs.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-slate-300" />}
                  </React.Fragment>
                ))}
              </div>
            )}
            
            {children}
          </div>
        </div>
      </main>

      {/* SUPPORT CHATBOT */}
      <SupportWidget apiKeys={currentProfile.apiKeys} />

      {/* MOBILE QUICK ACTIONS */}
      <MobileQuickActions onNavigate={onNavigate} />
    </div>
  );
};

const NavItem: React.FC<{
  icon: React.ReactNode,
  label: string,
  isActive: boolean,
  isCollapsed: boolean,
  onClick: () => void
}> = ({ icon, label, isActive, isCollapsed, onClick }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'} gap-4 px-4 py-3.5 rounded-2xl transition-all duration-200 group relative ${isActive
      ? 'bg-[#27bea5]/10 text-[#27bea5] font-bold'
      : 'text-slate-400 hover:text-[#27bea5] hover:bg-[#27bea5]/5'
      }`}
    title={isCollapsed ? label : undefined}
  >
    <div className={`transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`}>
      {icon}
    </div>
    {!isCollapsed && (
      <span className="whitespace-nowrap animate-in fade-in slide-in-from-left-2 duration-300">{label}</span>
    )}
    {isActive && !isCollapsed && (
      <div className="absolute right-4 w-1.5 h-1.5 rounded-full bg-[#27bea5]"></div>
    )}
  </button>
);

export default Layout;
