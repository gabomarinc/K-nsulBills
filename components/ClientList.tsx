
import React, { useState, useMemo } from 'react';
import {
  Search, Users, Wallet, Activity, LayoutList, LayoutGrid,
  Plus, Crown, Sparkles, TrendingUp, Target,
  Trophy, Percent, ArrowUpRight, BarChart3, Star, Lock, UserPlus, Clock,
  Calendar, Filter, Tag, X, ChevronDown, Trash2, CheckSquare, Square, Handshake
} from 'lucide-react';
import { Invoice, UserProfile, DbClient } from '../types';

export type ClientDateRange = 'ALL' | 'THIS_MONTH' | 'LAST_3_MONTHS' | 'THIS_YEAR' | 'CUSTOM';

interface ClientListProps {
  invoices: Invoice[];
  dbClients?: any[]; // NEW: Clients fetched from DB directly
  onSelectClient?: (clientName: string) => void;
  onCreateDocument: (client?: DbClient) => void; // Updated signature
  onCreateClient?: () => void;
  onDeleteClientsBulk?: (clients: { id?: string; name: string }[]) => Promise<void>;
  onDeleteClient?: (id: string, name: string) => void;
  onToggleVip?: (clientName: string, makeVip: boolean) => void;
  currencySymbol: string;
  currentUser?: UserProfile;
  onRefresh?: () => void;
  currentFilter?: string;
  onFilterChange?: (filter: string) => void;
  salesChannelsEnabled?: boolean;
  onNavigatePartners?: () => void;
}

interface AggregatedClient {
  name: string;
  taxId: string;
  totalInvoiced: number; // Lifetime Invoiced
  totalQuoted: number;   // Lifetime Quoted
  totalCollected: number;
  invoiceCount: number;
  quoteCount: number;
  quotesWon: number;
  lastInteraction: Date;
  firstInteraction?: Date;
  status: 'CLIENT' | 'PROSPECT';
  avgTicket: number;
  displayValue: number; // Invoiced vs Quoted (adapts to date filter)
  isVip: boolean;
  winRate: number;
  fullData: any;
  hasRecurrence?: boolean;
  nextRecurringDate?: string;
  createdAt?: Date;

  // Period stats
  periodInvoiced: number;
  periodQuoted: number;
  periodCollected: number;
  periodInvoiceCount: number;
  periodQuoteCount: number;
  hasActivityInPeriod: boolean;
  wasCreatedInPeriod: boolean;
}

const ClientList: React.FC<ClientListProps> = ({ 
  invoices, 
  dbClients = [], 
  onSelectClient, 
  onCreateDocument, 
  onCreateClient, 
  onDeleteClientsBulk,
  onDeleteClient,
  onToggleVip,
  currencySymbol, 
  currentUser, 
  onRefresh, 
  currentFilter = 'ALL', 
  onFilterChange,
  salesChannelsEnabled = false,
  onNavigatePartners
}) => {
  const [viewMode, setViewMode] = useState<'LIST' | 'GALLERY'>('GALLERY');
  const [selectedClientNames, setSelectedClientNames] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState<ClientDateRange>('ALL');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split('T')[0];
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  React.useEffect(() => { 
    setCurrentPage(1); 
    setSelectedClientNames([]);
  }, [searchTerm, currentFilter, dateRange, customStart, customEnd, selectedTag]);

  // Auto-refresh on mount to ensure fresh data
  React.useEffect(() => {
    if (onRefresh) onRefresh();
  }, []);

  // Check AI Access
  const hasAiAccess = !!currentUser?.apiKeys?.gemini || !!currentUser?.apiKeys?.openai;

  // --- DATE BOUNDARIES ---
  const { startDate, endDate, dateRangeLabel } = useMemo(() => {
    if (dateRange === 'ALL') return { startDate: null, endDate: null, dateRangeLabel: 'Todo el Historial' };
    const now = new Date();
    let start: Date;
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let label = '';

    if (dateRange === 'THIS_MONTH') {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      label = 'Este Mes';
    } else if (dateRange === 'LAST_3_MONTHS') {
      start = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate(), 0, 0, 0, 0);
      label = 'Últimos 3 Meses';
    } else if (dateRange === 'THIS_YEAR') {
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      label = 'Este Año';
    } else if (dateRange === 'CUSTOM') {
      start = new Date(customStart + 'T00:00:00');
      end = new Date(customEnd + 'T23:59:59');
      label = 'Personalizado';
    } else {
      start = new Date(0);
      label = 'Todo';
    }
    return { startDate: start, endDate: end, dateRangeLabel: label };
  }, [dateRange, customStart, customEnd]);

  // Extract unique tags from DB clients
  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    dbClients.forEach(c => {
      if (c.tags) {
        const list = typeof c.tags === 'string' ? c.tags.split(',') : Array.isArray(c.tags) ? c.tags : [];
        list.forEach((t: string) => {
          const trimmed = t.trim();
          if (trimmed && trimmed.toUpperCase() !== 'VIP') tagSet.add(trimmed);
        });
      }
    });
    return Array.from(tagSet).sort();
  }, [dbClients]);

  // --- AGGREGATION LOGIC ---
  const { clients, stats, counts } = useMemo(() => {
    const clientMap = new Map<string, AggregatedClient>();
    let totalPipelineValue = 0;
    let openOpportunitiesCount = 0;

    // 1. Process DB Clients (Base Layer)
    dbClients.forEach(dbClient => {
      if (!dbClient.name) return;
      const nameKey = dbClient.name.trim().toLowerCase();
      const createdAtDate = dbClient.createdAt ? new Date(dbClient.createdAt) : undefined;
      const wasCreatedInPeriod = !!(startDate && endDate && createdAtDate && createdAtDate >= startDate && createdAtDate <= endDate);

      clientMap.set(nameKey, {
        name: dbClient.name.trim(),
        taxId: dbClient.taxId || 'N/A',
        totalInvoiced: 0,
        totalQuoted: 0,
        totalCollected: 0,
        invoiceCount: 0,
        quoteCount: 0,
        quotesWon: 0,
        lastInteraction: createdAtDate || new Date(0),
        firstInteraction: createdAtDate,
        status: dbClient.status || 'PROSPECT',
        avgTicket: 0,
        displayValue: 0,
        isVip: false,
        winRate: 0,
        fullData: dbClient,
        createdAt: createdAtDate,
        periodInvoiced: 0,
        periodQuoted: 0,
        periodCollected: 0,
        periodInvoiceCount: 0,
        periodQuoteCount: 0,
        hasActivityInPeriod: false,
        wasCreatedInPeriod
      });
    });

    // 2. Process Invoices (Overlay Layer - Revenue)
    invoices.forEach(inv => {
      if (inv.type === 'Expense') return;
      if (!inv.clientName) return;

      const nameKey = inv.clientName.trim().toLowerCase();

      if (!clientMap.has(nameKey)) {
        clientMap.set(nameKey, {
          name: inv.clientName.trim(),
          taxId: inv.clientTaxId || 'N/A',
          totalInvoiced: 0,
          totalQuoted: 0,
          totalCollected: 0,
          invoiceCount: 0,
          quoteCount: 0,
          quotesWon: 0,
          lastInteraction: new Date(0),
          status: 'PROSPECT',
          avgTicket: 0,
          displayValue: 0,
          isVip: false,
          winRate: 0,
          fullData: { name: inv.clientName, taxId: inv.clientTaxId },
          periodInvoiced: 0,
          periodQuoted: 0,
          periodCollected: 0,
          periodInvoiceCount: 0,
          periodQuoteCount: 0,
          hasActivityInPeriod: false,
          wasCreatedInPeriod: false
        });
      }

      const client = clientMap.get(nameKey)!;
      const invDate = new Date(inv.date);

      if (invDate > client.lastInteraction) client.lastInteraction = invDate;
      if (!client.firstInteraction || invDate < client.firstInteraction) {
        client.firstInteraction = invDate;
        if (!client.createdAt) client.createdAt = invDate;
      }

      if (startDate && endDate && client.createdAt && client.createdAt >= startDate && client.createdAt <= endDate) {
        client.wasCreatedInPeriod = true;
      }

      if (inv.clientTaxId && (!client.taxId || client.taxId === 'N/A')) {
        client.taxId = inv.clientTaxId;
      }

      const inPeriod = !startDate || !endDate || (invDate >= startDate && invDate <= endDate);

      if (inv.type === 'Invoice') {
        if (inv.status !== 'Borrador' && inv.status !== 'Rechazada') {
          client.invoiceCount++;
          client.totalInvoiced += inv.total;
          // Promote to CLIENT immediately if they have a valid invoice
          client.status = 'CLIENT';

          if (inPeriod) {
            client.periodInvoiceCount++;
            client.periodInvoiced += inv.total;
            client.hasActivityInPeriod = true;
          }
        }

        let collected = 0;
        if (inv.amountPaid && inv.amountPaid > 0) {
          collected = inv.amountPaid;
        } else if (inv.status === 'Pagada' || inv.status === 'Aceptada') {
          collected = inv.total;
        }

        if (collected > 0) {
          client.totalCollected += collected;
          if (inPeriod) {
            client.periodCollected += collected;
            client.hasActivityInPeriod = true;
          }
        }
      } else if (inv.type === 'Quote') {
        client.quoteCount++;
        client.totalQuoted += inv.total;

        if (inPeriod) {
          client.periodQuoteCount++;
          client.periodQuoted += inv.total;
          client.hasActivityInPeriod = true;
        }

        const isOpportunity = inv.status === 'Enviada' || inv.status === 'Seguimiento' || inv.status === 'Negociacion';
        if (isOpportunity) {
          if (dateRange === 'ALL' || inPeriod) {
            totalPipelineValue += inv.total;
            openOpportunitiesCount++;
          }
        }

        if (inv.status === 'Aceptada') {
          client.status = 'CLIENT';
          client.quotesWon++;
        }
      }
    });

    const allClients = Array.from(clientMap.values());

    // --- VIP LOGIC BASED ON AVERAGE REVENUE PER CLIENT ---
    // Average revenue is calculated per client among active clients (or clients with invoices)
    const clientAccounts = allClients.filter(c => c.status === 'CLIENT');
    const totalClientRevenue = clientAccounts.reduce((acc, c) => acc + c.totalInvoiced, 0);
    const avgRevenuePerClient = clientAccounts.length > 0 
      ? totalClientRevenue / clientAccounts.length 
      : (allClients.length > 0 ? allClients.reduce((acc, c) => acc + c.totalInvoiced, 0) / allClients.length : 0);

    const processedClients = allClients.map(c => {
      let avgTicket = 0;
      let displayValue = 0;

      const isDateFiltered = dateRange !== 'ALL';

      if (c.status === 'PROSPECT') {
        if (isDateFiltered) {
          avgTicket = c.periodQuoteCount > 0 ? c.periodQuoted / c.periodQuoteCount : (c.quoteCount > 0 ? c.totalQuoted / c.quoteCount : 0);
          displayValue = c.periodQuoted;
        } else {
          avgTicket = c.quoteCount > 0 ? c.totalQuoted / c.quoteCount : 0;
          displayValue = c.totalQuoted;
        }
      } else {
        if (isDateFiltered) {
          avgTicket = c.periodInvoiceCount > 0 ? c.periodInvoiced / c.periodInvoiceCount : (c.invoiceCount > 0 ? c.totalInvoiced / c.invoiceCount : 0);
          displayValue = c.periodInvoiced;
        } else {
          avgTicket = c.invoiceCount > 0 ? c.totalInvoiced / c.invoiceCount : 0;
          displayValue = c.totalInvoiced;
        }
      }

      const winRate = c.quoteCount > 0 ? (c.quotesWon / c.quoteCount) * 100 : 0;

      // Check VIP criteria:
      // 1. Explicit VIP tag in client tags (Manual VIP: YES)
      // 2. Explicit NO_VIP tag in client tags (Manual VIP: NO)
      // 3. Otherwise: is their totalInvoiced ABOVE the client average revenue?
      const rawTags = c.fullData?.tags || '';
      const clientTags = typeof rawTags === 'string'
        ? rawTags.split(',').map((t: string) => t.trim().toUpperCase())
        : [];
      const hasVipTag = clientTags.includes('VIP');
      const hasNoVipTag = clientTags.includes('NO_VIP');
      const isAboveAverageRevenue = c.totalInvoiced > avgRevenuePerClient && c.totalInvoiced > 0;

      const isVip = hasVipTag || (!hasNoVipTag && isAboveAverageRevenue);

      // Find recurrence info for this client from invoices
      const clientDocs = invoices.filter(i => i.clientName.trim().toLowerCase() === c.name.trim().toLowerCase());
      const recurringDocs = clientDocs.filter(d => d.type === 'Invoice' && d.recurrence?.isRecurrent);
      
      let hasRecurrence = false;
      let nextRecurringDate = undefined;

      if (recurringDocs.length > 0) {
        const pendingRecurring = recurringDocs
          .filter(d => ['Borrador', 'Creada', 'Enviada', 'Seguimiento'].includes(d.status))
          .sort((a, b) => new Date(a.dueDate || a.date || 0).getTime() - new Date(b.dueDate || b.date || 0).getTime());

        if (pendingRecurring.length > 0) {
          hasRecurrence = true;
          nextRecurringDate = pendingRecurring[0].dueDate || pendingRecurring[0].date;
        }
      }

      return { ...c, avgTicket, displayValue, winRate, isVip, hasRecurrence, nextRecurringDate };
    });

    // Global Stats (Period-Aware)
    const isFiltered = dateRange !== 'ALL';
    const totalPortfolioValue = isFiltered
      ? processedClients.filter(c => c.status === 'CLIENT').reduce((acc, c) => acc + c.periodInvoiced, 0)
      : processedClients.filter(c => c.status === 'CLIENT').reduce((acc, c) => acc + c.totalInvoiced, 0);

    const totalActiveClients = isFiltered
      ? processedClients.filter(c => c.status === 'CLIENT' && c.periodInvoiceCount > 0).length
      : processedClients.filter(c => c.status === 'CLIENT').length;

    const totalInvoicesCount = isFiltered
      ? processedClients.reduce((acc, c) => acc + c.periodInvoiceCount, 0)
      : processedClients.reduce((acc, c) => acc + c.invoiceCount, 0);

    const avgGlobalTicket = totalInvoicesCount > 0 ? totalPortfolioValue / totalInvoicesCount : 0;

    // Counts for tabs
    const allCount = processedClients.length;
    const vipCount = processedClients.filter(c => c.isVip).length;
    const clientCount = processedClients.filter(c => c.status === 'CLIENT').length;
    const prospectCount = processedClients.filter(c => c.status === 'PROSPECT').length;

    return {
      clients: processedClients,
      stats: {
        totalPortfolioValue,
        totalActiveClients,
        avgGlobalTicket,
        avgRevenuePerClient,
        totalPipelineValue,
        openOpportunitiesCount
      },
      counts: {
        allCount,
        vipCount,
        clientCount,
        prospectCount
      }
    };

  }, [invoices, dbClients, dateRange, startDate, endDate]);

  const filteredClients = useMemo(() => {
    return clients.filter(c => {
      // 1. Search Query
      const q = searchTerm.toLowerCase().trim();
      const rawTags = c.fullData?.tags || '';
      const tagsStr = (typeof rawTags === 'string' ? rawTags : Array.isArray(rawTags) ? rawTags.join(' ') : '').toLowerCase();
      const matchesSearch = !q ||
        c.name.toLowerCase().includes(q) ||
        c.taxId.toLowerCase().includes(q) ||
        (c.fullData?.email || '').toLowerCase().includes(q) ||
        (c.fullData?.phone || '').toLowerCase().includes(q) ||
        tagsStr.includes(q);

      // 2. Status / VIP Tab
      let matchesType = true;
      if (currentFilter === 'CLIENT') matchesType = c.status === 'CLIENT';
      if (currentFilter === 'PROSPECT') matchesType = c.status === 'PROSPECT';
      if (currentFilter === 'VIP') matchesType = c.isVip;

      // 3. Tag Filter
      let matchesTag = true;
      if (selectedTag !== 'ALL') {
        const clientTags = typeof rawTags === 'string'
          ? rawTags.split(',').map((t: string) => t.trim().toLowerCase())
          : Array.isArray(rawTags) ? rawTags.map((t: string) => String(t).trim().toLowerCase()) : [];
        matchesTag = clientTags.includes(selectedTag.toLowerCase());
      }

      // 4. Date Range Filter
      let matchesDate = true;
      if (dateRange !== 'ALL' && startDate && endDate) {
        matchesDate = c.hasActivityInPeriod || c.wasCreatedInPeriod;
      }

      return matchesSearch && matchesType && matchesTag && matchesDate;
    }).sort((a, b) => {
      if (a.isVip && !b.isVip) return -1;
      if (!a.isVip && b.isVip) return 1;
      if (b.displayValue === a.displayValue) return b.lastInteraction.getTime() - a.lastInteraction.getTime();
      return b.displayValue - a.displayValue;
    });
  }, [clients, searchTerm, currentFilter, selectedTag, dateRange, startDate, endDate]);

  const totalPages = Math.ceil(filteredClients.length / ITEMS_PER_PAGE);
  const currentClients = filteredClients.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  // Bulk Selection Helpers
  const isAllCurrentSelected = currentClients.length > 0 && currentClients.every(c => selectedClientNames.includes(c.name));

  const toggleSelectAll = () => {
    if (isAllCurrentSelected) {
      const pageNames = currentClients.map(c => c.name);
      setSelectedClientNames(prev => prev.filter(name => !pageNames.includes(name)));
    } else {
      const pageNames = currentClients.map(c => c.name);
      setSelectedClientNames(prev => Array.from(new Set([...prev, ...pageNames])));
    }
  };

  const toggleSelectClient = (name: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedClientNames(prev => 
      prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]
    );
  };

  const clearSelection = () => setSelectedClientNames([]);

  const handleBulkDelete = async () => {
    if (!onDeleteClientsBulk || selectedClientNames.length === 0) return;
    const clientsToDelete = selectedClientNames.map(name => {
      const match = clients.find(c => c.name === name);
      return { id: match?.fullData?.id, name };
    });
    await onDeleteClientsBulk(clientsToDelete);
    setSelectedClientNames([]);
  };

  const handleBulkToggleVip = async (makeVip: boolean) => {
    if (!onToggleVip || selectedClientNames.length === 0) return;
    for (const name of selectedClientNames) {
      await onToggleVip(name, makeVip);
    }
    setSelectedClientNames([]);
  };

  const getInitials = (name: string) => name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
  const getRandomColor = (name: string) => {
    const colors = ['bg-rose-100 text-rose-600', 'bg-blue-100 text-blue-600', 'bg-teal-100 text-teal-600', 'bg-indigo-100 text-indigo-600'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in pb-16 relative">

      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-3">
          {salesChannelsEnabled && onNavigatePartners && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              <button
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-white text-[#1c2938] shadow-sm flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5 text-[#27bea5]" /> Clientes
              </button>
              <button
                onClick={onNavigatePartners}
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-[#1c2938] transition-colors flex items-center gap-1.5"
              >
                <Handshake className="w-3.5 h-3.5" /> Partners
              </button>
            </div>
          )}
          <div>
            <h1 className="text-3xl font-bold text-[#1c2938] tracking-tight">Directorio de Clientes</h1>
            <p className="text-slate-500 mt-1 text-lg font-light">Tus relaciones comerciales, organizadas.</p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          {/* View Mode Toggle (GALLERY is default) */}
          <div className="flex bg-white p-1 rounded-2xl border border-slate-200 shadow-sm">
            <button
              onClick={() => setViewMode('GALLERY')}
              className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold ${
                viewMode === 'GALLERY'
                  ? 'bg-[#1c2938] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Vista Galería (Tarjetas)"
            >
              <LayoutGrid className="w-4 h-4" />
              <span className="hidden sm:inline">Tarjetas</span>
            </button>
            <button
              onClick={() => setViewMode('LIST')}
              className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold ${
                viewMode === 'LIST'
                  ? 'bg-[#1c2938] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Vista Lista (Tabla)"
            >
              <LayoutList className="w-4 h-4" />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>

          <button
            onClick={onCreateClient || (() => onCreateDocument())}
            className="bg-[#1c2938] text-white px-5 py-3 rounded-2xl font-bold hover:bg-[#27bea5] transition-all flex items-center justify-center gap-2 shadow-xl group active:scale-95 text-sm"
          >
            <UserPlus className="w-4 h-4 group-hover:scale-110 transition-transform" /> <span>Nuevo Cliente</span>
          </button>
        </div>
      </div>

      {/* KPI Section - Standard (Period-Aware) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6 pb-4 md:pb-0">
        {/* Card 1: Active Clients */}
        <div className="bg-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] shadow-sm border border-slate-50 relative overflow-hidden group hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-blue-50 rounded-full -translate-y-1/2 translate-x-1/2"></div>
          <div className="relative z-10">
            <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4">
              <div className="p-2 bg-blue-50 text-blue-600 rounded-lg md:rounded-xl"><Users className="w-4 h-4 md:w-6 md:h-6" /></div>
            </div>
            <p className="text-slate-400 text-[10px] md:text-xs font-bold uppercase tracking-widest truncate">
              {dateRange !== 'ALL' ? 'Clientes Activos (Periodo)' : 'Clientes Activos'}
            </p>
            <h3 className="text-lg md:text-2xl font-bold text-[#1c2938] mt-0.5 md:mt-1 tracking-tight">{stats.totalActiveClients}</h3>
          </div>
        </div>

        {/* Card 2: Portfolio Value (INVOICED BASED) */}
        <div className="bg-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] shadow-sm border border-slate-50 relative overflow-hidden group hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-amber-50 rounded-full -translate-y-1/2 translate-x-1/2"></div>
          <div className="relative z-10">
            <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4">
              <div className="p-2 bg-amber-50 text-amber-600 rounded-lg md:rounded-xl"><Wallet className="w-4 h-4 md:w-6 md:h-6" /></div>
            </div>
            <p className="text-slate-400 text-[10px] md:text-xs font-bold uppercase tracking-widest truncate">
              {dateRange !== 'ALL' ? 'Valor Cartera (Periodo)' : 'Valor Cartera (Fac.)'}
            </p>
            <h3 className="text-lg md:text-2xl font-bold text-[#1c2938] mt-0.5 md:mt-1 tracking-tight">{currencySymbol} {stats.totalPortfolioValue.toLocaleString()}</h3>
          </div>
        </div>

        {/* Card 3: Avg Ticket & Client Average Revenue */}
        <div className="bg-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] shadow-sm border border-slate-50 relative overflow-hidden group hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-purple-50 rounded-full -translate-y-1/2 translate-x-1/2"></div>
          <div className="relative z-10">
            <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4">
              <div className="p-2 bg-purple-50 text-purple-600 rounded-lg md:rounded-xl"><BarChart3 className="w-4 h-4 md:w-6 md:h-6" /></div>
            </div>
            <p className="text-slate-400 text-[10px] md:text-xs font-bold uppercase tracking-widest truncate">
              {dateRange !== 'ALL' ? 'Ticket Prom. (Periodo)' : 'Ticket Promedio'}
            </p>
            <h3 className="text-lg md:text-2xl font-bold text-[#1c2938] mt-0.5 md:mt-1 tracking-tight">{currencySymbol} {stats.avgGlobalTicket.toLocaleString(undefined, { maximumFractionDigits: 0 })}</h3>
            <p className="text-[10px] text-amber-600 font-semibold mt-1 truncate" title="Clientes que facturen por encima de esta media son VIP">
              Media/Cliente: {currencySymbol} {stats.avgRevenuePerClient.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </p>
          </div>
        </div>

        {/* Card 4: Radar (REAL DATA) */}
        <div className="bg-[#1c2938] p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] shadow-lg relative overflow-hidden group text-white">
          <div className="absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-[#27bea5] rounded-full blur-[30px] md:blur-[40px] opacity-20 -translate-y-1/2 translate-x-1/2"></div>
          <div className="relative z-10 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2 md:mb-4">
              <div className="p-2 bg-white/10 text-[#27bea5] rounded-lg md:rounded-xl"><Sparkles className="w-4 h-4 md:w-6 md:h-6" /></div>
              {!hasAiAccess && <Lock className="w-3 h-3 md:w-4 md:h-4 text-slate-400" />}
            </div>

            <div>
              <p className="text-slate-400 text-[10px] md:text-xs font-bold uppercase tracking-widest mb-0.5 md:mb-1 truncate">
                {dateRange !== 'ALL' ? 'Oportunidades (Periodo)' : 'Oportunidades'}
              </p>
              {stats.totalPipelineValue > 0 ? (
                <>
                  <h3 className="text-base md:text-2xl font-bold leading-tight mb-0.5 md:mb-1 truncate">{currencySymbol} {stats.totalPipelineValue.toLocaleString()}</h3>
                  <p className="text-[9px] md:text-xs text-[#27bea5] font-medium flex items-center gap-1">
                    <Target className="w-3 h-3" /> <span className="truncate">{stats.openOpportunitiesCount} Activas</span>
                  </p>
                </>
              ) : (
                <h3 className="text-xs md:text-lg font-bold text-slate-300">Sin Datos</h3>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FILTERS & SEARCH TOOLBAR */}
      <div className="space-y-4 bg-white p-4 md:p-6 rounded-[2rem] border border-slate-100 shadow-sm">
        {/* ROW 1: STATUS TABS & SEARCH */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <div className="flex bg-slate-100 p-1.5 rounded-2xl w-full md:w-auto overflow-x-auto shrink-0">
            {(['ALL', 'VIP', 'CLIENT', 'PROSPECT'] as const).map(f => {
              const label = f === 'ALL' ? 'Todos' : f === 'VIP' ? 'VIP' : f === 'CLIENT' ? 'Clientes' : 'Prospectos';
              const count = f === 'ALL' ? counts.allCount : f === 'VIP' ? counts.vipCount : f === 'CLIENT' ? counts.clientCount : counts.prospectCount;
              return (
                <button
                  key={f}
                  onClick={() => onFilterChange?.(f)}
                  className={`flex-1 md:flex-none px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${currentFilter === f ? (f === 'VIP' ? 'bg-white text-amber-600 shadow-sm' : 'bg-white text-[#1c2938] shadow-sm') : 'text-slate-400 hover:text-slate-600'}`}
                >
                  <span>{label}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${currentFilter === f ? (f === 'VIP' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-[#1c2938]') : 'bg-slate-200/60 text-slate-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 relative group w-full">
            <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400 group-focus-within:text-[#27bea5] transition-colors" />
            <input
              type="text"
              placeholder="Buscar por cliente, RUC, correo, etiqueta..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-full pl-12 pr-10 py-3 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-medium text-[#1c2938] focus:bg-white focus:border-[#27bea5] focus:ring-1 focus:ring-[#27bea5] outline-none transition-all"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* ROW 2: DATE RANGE SELECTOR & TAG FILTER */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mr-1">
              <Calendar className="w-3.5 h-3.5 text-[#27bea5]" /> Periodo:
            </span>

            <div className="flex bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
              {[
                { id: 'ALL', label: 'Todo el Historial' },
                { id: 'THIS_MONTH', label: 'Este Mes' },
                { id: 'LAST_3_MONTHS', label: 'Últimos 3 Meses' },
                { id: 'THIS_YEAR', label: 'Este Año' },
                { id: 'CUSTOM', label: 'Personalizado' },
              ].map(d => (
                <button
                  key={d.id}
                  onClick={() => setDateRange(d.id as ClientDateRange)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    dateRange === d.id
                      ? 'bg-[#1c2938] text-white shadow-sm'
                      : 'text-slate-500 hover:text-[#1c2938]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Custom Date Pickers */}
            {dateRange === 'CUSTOM' && (
              <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 animate-in fade-in text-xs font-semibold text-slate-600">
                <span>Desde:</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs outline-none focus:border-[#27bea5]"
                />
                <span>Hasta:</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs outline-none focus:border-[#27bea5]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto justify-end">
            {/* Tag Filter Dropdown */}
            {availableTags.length > 0 && (
              <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-bold text-slate-500">Etiqueta:</span>
                <select
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="bg-transparent text-xs font-bold text-[#1c2938] outline-none cursor-pointer"
                >
                  <option value="ALL">Todas</option>
                  {availableTags.map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Reset Filters button if any active */}
            {(dateRange !== 'ALL' || selectedTag !== 'ALL' || searchTerm !== '' || currentFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setDateRange('ALL');
                  setSelectedTag('ALL');
                  setSearchTerm('');
                  onFilterChange?.('ALL');
                }}
                className="text-xs font-bold text-slate-500 hover:text-red-600 transition-colors flex items-center gap-1 px-3 py-1.5 rounded-xl hover:bg-red-50 bg-slate-50 border border-slate-100"
              >
                <X className="w-3.5 h-3.5" /> Limpiar filtros
              </button>
            )}
          </div>
        </div>

        {/* ACTIVE FILTER SUMMARY PILL */}
        {dateRange !== 'ALL' && (
          <div className="flex items-center justify-between bg-[#27bea5]/10 border border-[#27bea5]/20 text-[#1c2938] px-4 py-2.5 rounded-xl text-xs font-medium animate-in fade-in">
            <span className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#27bea5]" />
              <span>
                Filtrado por <strong>{dateRangeLabel}</strong>: mostrando <strong>{filteredClients.length}</strong> de {clients.length} contactos con actividad en este rango.
              </span>
            </span>
            <button
              onClick={() => setDateRange('ALL')}
              className="text-xs text-[#27bea5] font-bold hover:underline ml-2 whitespace-nowrap"
            >
              Ver todo el historial
            </button>
          </div>
        )}
      </div>

      {filteredClients.length > 0 ? (
        <>
          {/* ===================== VIEW MODE 1: LIST VIEW ===================== */}
          {viewMode === 'LIST' ? (
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-4 pl-6 pr-2 w-10">
                        <button
                          type="button"
                          onClick={toggleSelectAll}
                          className="text-slate-400 hover:text-[#1c2938] transition-colors flex items-center"
                          title={isAllCurrentSelected ? "Deseleccionar todos" : "Seleccionar página"}
                        >
                          {isAllCurrentSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#27bea5]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </th>
                      <th className="py-4 px-4">Cliente / Contacto</th>
                      <th className="py-4 px-4 text-center">Tipo</th>
                      <th className="py-4 px-4 text-center">Estado VIP</th>
                      <th className="py-4 px-4 text-right">
                        {dateRange !== 'ALL' ? 'Facturado (Periodo)' : 'Facturado / Cotizado'}
                      </th>
                      <th className="py-4 px-4 text-right">Ticket Prom.</th>
                      <th className="py-4 px-4 text-center">Última Actividad</th>
                      <th className="py-4 pr-6 pl-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 text-sm">
                    {currentClients.map((client) => {
                      const isSelected = selectedClientNames.includes(client.name);
                      return (
                        <tr
                          key={client.name}
                          onClick={() => onSelectClient && onSelectClient(client.name)}
                          className={`hover:bg-slate-50/80 cursor-pointer transition-colors ${
                            isSelected ? 'bg-teal-50/30' : client.isVip ? 'bg-amber-50/10' : ''
                          }`}
                        >
                          <td className="py-4 pl-6 pr-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={(e) => toggleSelectClient(client.name, e)}
                              className="text-slate-400 hover:text-[#1c2938] transition-colors"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-[#27bea5]" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                                client.isVip ? 'bg-amber-100 text-amber-700' : getRandomColor(client.name)
                              }`}>
                                {client.isVip ? <Crown className="w-4 h-4 fill-amber-700" /> : getInitials(client.name)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-[#1c2938] hover:text-[#27bea5] transition-colors truncate">
                                  {client.name}
                                </p>
                                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                                  <span>{client.taxId}</span>
                                  {client.fullData?.email && (
                                    <span className="truncate max-w-[150px]">• {client.fullData.email}</span>
                                  )}
                                </div>
                                {client.fullData?.tags && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {(typeof client.fullData.tags === 'string' ? client.fullData.tags.split(',') : []).slice(0, 2).map((t: string, idx: number) => {
                                      const trimmed = t.trim();
                                      if (!trimmed || trimmed.toUpperCase() === 'VIP' || trimmed.toUpperCase() === 'NO_VIP') return null;
                                      return (
                                        <span key={idx} className="text-[9px] px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                                          {trimmed}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-center">
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                              client.status === 'CLIENT'
                                ? 'bg-teal-50 text-[#27bea5] border border-teal-100'
                                : 'bg-purple-50 text-purple-600 border border-purple-100'
                            }`}>
                              {client.status === 'CLIENT' ? 'Cliente' : 'Prospecto'}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                            {onToggleVip ? (
                              <button
                                type="button"
                                onClick={() => onToggleVip(client.name, !client.isVip)}
                                title={client.isVip ? "Quitar estado VIP (click para desmarcar)" : "Marcar como VIP (click para asignar)"}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 mx-auto transition-all ${
                                  client.isVip
                                    ? 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 shadow-sm'
                                    : 'text-slate-300 hover:text-amber-600 hover:bg-amber-50'
                                }`}
                              >
                                <Crown className={`w-3.5 h-3.5 ${client.isVip ? 'fill-amber-700 text-amber-700' : ''}`} />
                                <span>{client.isVip ? 'VIP' : 'Hacer VIP'}</span>
                              </button>
                            ) : (
                              client.isVip ? (
                                <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1">
                                  <Crown className="w-3 h-3 fill-amber-700" /> VIP
                                </span>
                              ) : (
                                <span className="text-slate-300 text-xs">-</span>
                              )
                            )}
                          </td>
                          <td className="py-4 px-4 text-right">
                            <p className="font-bold text-[#1c2938]">
                              {currencySymbol} {client.displayValue.toLocaleString()}
                            </p>
                            {dateRange !== 'ALL' && (
                              <p className="text-[10px] text-slate-400">
                                Hist: {currencySymbol} {(client.status === 'PROSPECT' ? client.totalQuoted : client.totalInvoiced).toLocaleString()}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-4 text-right text-slate-600 font-medium">
                            {currencySymbol} {client.avgTicket.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </td>
                          <td className="py-4 px-4 text-center text-xs text-slate-500">
                            {client.lastInteraction.getTime() > 0 ? (
                              <span>{client.lastInteraction.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                            {client.hasRecurrence && client.nextRecurringDate && (
                              <span className="block text-[9px] text-emerald-600 font-bold">
                                Recurrente
                              </span>
                            )}
                          </td>
                          <td className="py-4 pr-6 pl-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => onCreateDocument(client.fullData)}
                                className="p-2 rounded-lg bg-slate-50 hover:bg-[#1c2938] hover:text-white text-slate-600 transition-colors"
                                title="Crear Documento"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                              {onDeleteClient && client.fullData?.id && (
                                <button
                                  onClick={() => onDeleteClient(client.fullData.id, client.name)}
                                  className="p-2 rounded-lg bg-slate-50 hover:bg-red-50 hover:text-red-600 text-slate-400 transition-colors"
                                  title="Eliminar Cliente"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile View for List Mode */}
              <div className="md:hidden divide-y divide-slate-100">
                {currentClients.map((client) => {
                  const isSelected = selectedClientNames.includes(client.name);
                  return (
                    <div
                      key={client.name}
                      onClick={() => onSelectClient && onSelectClient(client.name)}
                      className={`p-4 flex items-center justify-between transition-colors ${
                        isSelected ? 'bg-teal-50/30' : client.isVip ? 'bg-amber-50/20' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => toggleSelectClient(client.name, e)}
                          className="text-slate-400 hover:text-[#1c2938] shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-[#27bea5]" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )}
                        </button>
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                          client.isVip ? 'bg-amber-100 text-amber-700' : getRandomColor(client.name)
                        }`}>
                          {client.isVip ? <Crown className="w-4 h-4 fill-amber-700" /> : getInitials(client.name)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-[#1c2938] text-sm truncate">{client.name}</h4>
                          <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                            {client.status === 'CLIENT' ? 'Cliente' : 'Prospecto'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <p className="font-bold text-[#1c2938] text-sm">{currencySymbol} {client.displayValue.toLocaleString()}</p>
                        {onToggleVip ? (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onToggleVip(client.name, !client.isVip); }}
                            className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded flex items-center gap-1 ${
                              client.isVip ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <Crown className={`w-2.5 h-2.5 ${client.isVip ? 'fill-amber-700' : ''}`} /> VIP
                          </button>
                        ) : (
                          client.isVip && <span className="text-[9px] font-bold text-amber-600 uppercase tracking-widest flex items-center gap-0.5"><Crown className="w-2.5 h-2.5 fill-amber-600" /> VIP</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* ===================== VIEW MODE 2: GALLERY VIEW (DEFAULT) ===================== */
            <>
              {/* Mobile View for Gallery */}
              <div className="md:hidden space-y-4">
                {currentClients.map((client) => {
                  const isSelected = selectedClientNames.includes(client.name);
                  return (
                    <div
                      key={client.name}
                      onClick={() => onSelectClient && onSelectClient(client.name)}
                      className={`bg-white p-4 rounded-2xl border ${
                        isSelected 
                          ? 'border-[#27bea5] bg-teal-50/20' 
                          : client.isVip 
                          ? 'border-amber-100 bg-gradient-to-br from-amber-50/30 to-white' 
                          : 'border-slate-50'
                      } shadow-sm flex items-center justify-between active:bg-slate-50 transition-colors`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => toggleSelectClient(client.name, e)}
                          className="text-slate-400 hover:text-[#1c2938] shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-[#27bea5]" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )}
                        </button>
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${
                          client.isVip ? 'bg-amber-100 text-amber-700' : getRandomColor(client.name)
                        }`}>
                          {client.isVip ? <Crown className="w-5 h-5 fill-amber-700" /> : getInitials(client.name)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-[#1c2938] text-base leading-tight truncate">{client.name}</h4>
                          <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">{client.status === 'CLIENT' ? 'Cliente' : 'Prospecto'}</p>
                        </div>
                      </div>
                      <div className="text-right flex flex-col items-end gap-1 shrink-0">
                        <p className="font-bold text-[#1c2938] text-sm">{currencySymbol} {client.displayValue.toLocaleString()}</p>
                        {dateRange !== 'ALL' && (
                          <span className="text-[9px] text-slate-400">
                            Hist: {currencySymbol} {(client.status === 'PROSPECT' ? client.totalQuoted : client.totalInvoiced).toLocaleString()}
                          </span>
                        )}
                        {onToggleVip ? (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onToggleVip(client.name, !client.isVip); }}
                            className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded flex items-center gap-1 ${
                              client.isVip ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <Crown className={`w-2.5 h-2.5 ${client.isVip ? 'fill-amber-700' : ''}`} /> VIP
                          </button>
                        ) : (
                          client.isVip && <span className="text-[9px] font-bold text-amber-600 uppercase tracking-widest flex items-center gap-0.5"><Crown className="w-2.5 h-2.5 fill-amber-600" /> VIP</span>
                        )}
                        {client.hasRecurrence && client.nextRecurringDate && (
                          <span className="text-[8px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded font-bold uppercase tracking-tight">
                            Recurrente: {new Date(client.nextRecurringDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Gallery Grid */}
              <div className="hidden md:grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {currentClients.map((client) => {
                  const isSelected = selectedClientNames.includes(client.name);
                  return (
                    <div
                      key={client.name}
                      onClick={() => onSelectClient && onSelectClient(client.name)}
                      className={`rounded-[2rem] p-6 border shadow-sm hover:shadow-xl transition-all duration-300 group relative flex flex-col justify-between h-[360px] cursor-pointer ${
                        isSelected
                          ? 'border-[#27bea5] ring-2 ring-[#27bea5]/30 bg-teal-50/10'
                          : client.isVip 
                          ? 'bg-gradient-to-br from-amber-50/50 to-white border-amber-200' 
                          : 'bg-white border-slate-100 hover:border-[#27bea5]/30'
                      }`}
                    >
                      {/* Top Header inside Card */}
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={(e) => toggleSelectClient(client.name, e)}
                            className="text-slate-300 hover:text-[#1c2938] transition-colors p-0.5"
                            title={isSelected ? "Deseleccionar" : "Seleccionar"}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-5 h-5 text-[#27bea5]" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </button>
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-base font-bold shadow-sm ${
                            client.isVip ? 'bg-amber-100 text-amber-700' : getRandomColor(client.name)
                          }`}>
                            {client.isVip ? <Crown className="w-5 h-5 fill-amber-700" /> : getInitials(client.name)}
                          </div>
                        </div>

                        {/* Badges / VIP Toggle */}
                        <div className="flex flex-col items-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {onToggleVip ? (
                            <button
                              type="button"
                              onClick={() => onToggleVip(client.name, !client.isVip)}
                              title={client.isVip ? "Quitar estado VIP (click para desmarcar)" : "Marcar como VIP (click para asignar)"}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 border transition-all ${
                                client.isVip
                                  ? 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200 shadow-sm'
                                  : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200'
                              }`}
                            >
                              <Crown className={`w-3 h-3 ${client.isVip ? 'fill-amber-700 text-amber-700' : ''}`} />
                              <span>{client.isVip ? 'VIP' : 'Hacer VIP'}</span>
                            </button>
                          ) : (
                            client.isVip && (
                              <span className="bg-amber-100 text-amber-800 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 border border-amber-200">
                                <Star className="w-3 h-3 fill-amber-800" /> VIP
                              </span>
                            )
                          )}
                          {client.status === 'PROSPECT' && (
                            <span className="bg-purple-50 text-purple-600 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border border-purple-100">
                              Prospecto
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Middle Content */}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-bold text-[#1c2938] leading-tight line-clamp-2 mb-1 group-hover:text-[#27bea5] transition-colors">{client.name}</h3>
                        <p className="text-xs text-slate-400 font-mono mb-2">{client.taxId}</p>

                        {/* Client Tags */}
                        {client.fullData?.tags && (
                          <div className="flex flex-wrap gap-1 mb-3">
                            {(typeof client.fullData.tags === 'string' ? client.fullData.tags.split(',') : []).slice(0, 3).map((t: string, idx: number) => {
                              const trimmed = t.trim();
                              if (!trimmed || trimmed.toUpperCase() === 'VIP' || trimmed.toUpperCase() === 'NO_VIP') return null;
                              return (
                                <span
                                  key={idx}
                                  className="text-[9px] px-2 py-0.5 rounded-md font-semibold bg-slate-100 text-slate-600"
                                >
                                  {trimmed}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center text-sm">
                            <span className="text-slate-400 font-medium text-xs">
                              {client.status === 'PROSPECT' ? 'Valor Potencial' : 'Facturado'}
                              {dateRange !== 'ALL' && ' (Periodo)'}
                            </span>
                            <span className="font-bold text-[#1c2938]">{currencySymbol} {client.displayValue.toLocaleString()}</span>
                          </div>

                          {dateRange !== 'ALL' && (
                            <div className="flex justify-between items-center text-[10px] text-slate-400">
                              <span>Total Histórico:</span>
                              <span className="font-semibold">{currencySymbol} {(client.status === 'PROSPECT' ? client.totalQuoted : client.totalInvoiced).toLocaleString()}</span>
                            </div>
                          )}

                          {client.hasRecurrence && client.nextRecurringDate && (
                            <div className="flex justify-between items-center text-[11px] bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-xl border border-emerald-100/50 mt-1">
                              <span className="font-medium flex items-center gap-1">
                                <Clock className="w-3 h-3 text-emerald-600 animate-pulse" /> Recurrente:
                              </span>
                              <span className="font-bold">
                                {new Date(client.nextRecurringDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Actions */}
                      <div className="pt-3 border-t border-slate-100/60 flex justify-between items-center mt-2" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-slate-400 uppercase font-bold">Ticket Prom.</span>
                          <span className="text-xs font-bold text-slate-600">{currencySymbol} {client.avgTicket.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onCreateDocument(client.fullData)}
                            className="p-2 rounded-xl bg-slate-50 text-slate-600 hover:bg-[#1c2938] hover:text-white transition-colors shadow-sm"
                            title="Crear Documento"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          {onDeleteClient && client.fullData?.id && (
                            <button
                              onClick={() => onDeleteClient(client.fullData.id, client.name)}
                              className="p-2 rounded-xl bg-slate-50 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shadow-sm"
                              title="Eliminar Cliente"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ===================== FLOATING BULK ACTIONS TOOLBAR ===================== */}
          {selectedClientNames.length > 0 && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1c2938] text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in slide-in-from-bottom-5 duration-300 max-w-[90vw] overflow-x-auto">
              <div className="flex items-center gap-2 pr-2 border-r border-slate-700 shrink-0">
                <CheckSquare className="w-4 h-4 text-[#27bea5]" />
                <span className="text-xs font-bold whitespace-nowrap">{selectedClientNames.length} seleccionados</span>
              </div>

              {onToggleVip && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleBulkToggleVip(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Crown className="w-3.5 h-3.5 fill-amber-400" /> Marcar VIP
                  </button>
                  <button
                    onClick={() => handleBulkToggleVip(false)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    Quitar VIP
                  </button>
                </div>
              )}

              {onDeleteClientsBulk && (
                <button
                  onClick={handleBulkDelete}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Eliminar ({selectedClientNames.length})
                </button>
              )}

              <button
                onClick={clearSelection}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors ml-1 shrink-0"
                title="Deseleccionar todos"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* PAGINATION */}
          {totalPages > 1 && (
            <div className="flex justify-center items-center gap-4 pt-8 pb-4">
              <button 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 disabled:opacity-50 hover:bg-slate-50 transition-colors shadow-sm bg-white"
              >
                Anterior
              </button>
              <span className="text-sm font-bold text-slate-400">
                {currentPage} de {totalPages}
              </span>
              <button 
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-[#1c2938] disabled:opacity-50 hover:bg-slate-50 transition-colors shadow-sm bg-white"
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="py-20 text-center border-2 border-dashed border-slate-100 rounded-[3rem] bg-slate-50/50">
          <Users className="w-20 h-20 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-[#1c2938]">Sin resultados</h3>
          <p className="text-sm text-slate-400 mt-1">Prueba ajustando los filtros o el periodo seleccionado.</p>
        </div>
      )}
    </div>
  );
};

export default ClientList;
