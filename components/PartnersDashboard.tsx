import React, { useMemo, useState } from 'react';
import {
  Handshake,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Save,
  Loader2,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  DollarSign,
  Percent,
  Layers,
  Award,
  Calculator,
  Phone,
  Mail,
} from 'lucide-react';
import {
  AppView,
  BusinessLine,
  CatalogItem,
  Invoice,
  Partner,
  PartnerFlowType,
  PartnerSchemeType,
} from '../types';
import {
  PARTNER_COLORS,
  calculatePartnerEconomics,
  computeSalesChannelAnalytics,
  formatPartnerDealSummary,
} from '../services/salesChannelsService';
import { useAlert } from './AlertSystem';

interface PartnersDashboardProps {
  partners: Partner[];
  businessLines: BusinessLine[];
  invoices: Invoice[];
  catalogItems: CatalogItem[];
  currencySymbol: string;
  onSavePartner: (partner: Partner) => Promise<void>;
  onDeletePartner: (partnerId: string) => Promise<void>;
  onNavigate?: (view: AppView) => void;
}

const CATEGORY_PRESETS = [
  'Real Estate',
  'Agencia Marketing',
  'Revendedor',
  'Partner Tecnológico',
  'Referidor',
  'Alianza Comercial',
];

const PartnersDashboard: React.FC<PartnersDashboardProps> = ({
  partners,
  businessLines,
  invoices,
  catalogItems,
  currencySymbol,
  onSavePartner,
  onDeletePartner,
  onNavigate,
}) => {
  const alert = useAlert();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [simAmount, setSimAmount] = useState<number>(1500);

  const [formData, setFormData] = useState<Partial<Partner>>({
    name: '',
    category: 'Agencia Marketing',
    contactName: '',
    email: '',
    phone: '',
    notes: '',
    status: 'ACTIVE',
    color: PARTNER_COLORS[0],
    defaultBusinessLineId: '',
    flowType: 'OUTGOING',
    schemeType: 'PERCENTAGE',
    percentageRate: 20,
    fixedAmount: 150,
    thresholdAmount: 1200,
  });

  const analytics = useMemo(
    () => computeSalesChannelAnalytics(invoices, businessLines, partners, catalogItems, currencySymbol),
    [invoices, businessLines, partners, catalogItems, currencySymbol]
  );

  const partnerStatsMap = useMemo(() => {
    const map = new Map<string, (typeof analytics.byPartner)[number]>();
    analytics.byPartner.forEach((ps) => map.set(ps.id, ps));
    return map;
  }, [analytics.byPartner]);

  const filteredPartners = useMemo(() => {
    return partners
      .filter((p) => {
        if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
        const q = searchTerm.toLowerCase();
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.contactName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const netA = partnerStatsMap.get(a.id)?.netRevenue || 0;
        const netB = partnerStatsMap.get(b.id)?.netRevenue || 0;
        return netB - netA;
      });
  }, [partners, searchTerm, statusFilter, partnerStatsMap]);

  const activePartnersCount = partners.filter((p) => p.status === 'ACTIVE').length;

  const openNewModal = () => {
    setEditingPartner(null);
    setFormData({
      name: '',
      category: 'Agencia Marketing',
      contactName: '',
      email: '',
      phone: '',
      notes: '',
      status: 'ACTIVE',
      color: PARTNER_COLORS[partners.length % PARTNER_COLORS.length],
      defaultBusinessLineId: '',
      flowType: 'OUTGOING',
      schemeType: 'MIXED_THRESHOLD',
      percentageRate: 30,
      fixedAmount: 150,
      thresholdAmount: 1200,
    });
    setSimAmount(1500);
    setIsModalOpen(true);
  };

  const openEditModal = (partner: Partner) => {
    setEditingPartner(partner);
    setFormData({
      ...partner,
      defaultBusinessLineId: partner.defaultBusinessLineId || '',
    });
    setSimAmount(partner.thresholdAmount ? Math.max(partner.thresholdAmount + 300, 1500) : 1500);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name?.trim()) return;
    setIsSaving(true);
    try {
      const payload: Partner = editingPartner
        ? ({
            ...editingPartner,
            ...formData,
            name: formData.name.trim(),
            defaultBusinessLineId: formData.defaultBusinessLineId || undefined,
          } as Partner)
        : {
            id: `prt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            name: formData.name.trim(),
            category: formData.category || 'Partner',
            contactName: formData.contactName?.trim() || undefined,
            email: formData.email?.trim() || undefined,
            phone: formData.phone?.trim() || undefined,
            notes: formData.notes?.trim() || undefined,
            status: formData.status || 'ACTIVE',
            color: formData.color || PARTNER_COLORS[0],
            defaultBusinessLineId: formData.defaultBusinessLineId || undefined,
            flowType: (formData.flowType || 'OUTGOING') as PartnerFlowType,
            schemeType: (formData.schemeType || 'PERCENTAGE') as PartnerSchemeType,
            percentageRate: formData.percentageRate !== undefined ? Number(formData.percentageRate) : 0,
            fixedAmount: formData.fixedAmount !== undefined ? Number(formData.fixedAmount) : 0,
            thresholdAmount: formData.thresholdAmount !== undefined ? Number(formData.thresholdAmount) : 0,
          };

      await onSavePartner(payload);
      setIsModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (partner: Partner) => {
    const confirmed = await alert.confirm({
      title: `¿Eliminar partner "${partner.name}"?`,
      message: 'Las facturas ya emitidas conservarán su historial, pero este partner ya no aparecerá disponible.',
      confirmText: 'Sí, Eliminar',
      type: 'danger',
    });
    if (confirmed) {
      await onDeletePartner(partner.id);
    }
  };

  // Live preview inside modal
  const simPreview = useMemo(() => {
    const mockPartner: Partner = {
      id: 'sim',
      name: formData.name || 'Partner',
      status: 'ACTIVE',
      color: '#27bea5',
      flowType: (formData.flowType || 'OUTGOING') as PartnerFlowType,
      schemeType: (formData.schemeType || 'PERCENTAGE') as PartnerSchemeType,
      percentageRate: Number(formData.percentageRate) || 0,
      fixedAmount: Number(formData.fixedAmount) || 0,
      thresholdAmount: Number(formData.thresholdAmount) || 0,
    };
    return calculatePartnerEconomics(simAmount, mockPartner);
  }, [simAmount, formData.flowType, formData.schemeType, formData.percentageRate, formData.fixedAmount, formData.thresholdAmount, formData.name]);

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in pb-12">
      {/* HEADER + SUBMENU SWITCHER */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 border-b border-slate-100 pb-6">
        <div className="space-y-3">
          {onNavigate && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => onNavigate(AppView.CLIENTS)}
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-[#1c2938] transition-colors flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" /> Clientes
              </button>
              <button
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-white text-[#1c2938] shadow-sm flex items-center gap-1.5"
              >
                <Handshake className="w-3.5 h-3.5 text-[#27bea5]" /> Partners
              </button>
            </div>
          )}
          <div>
            <h1 className="text-3xl font-bold text-[#1c2938] tracking-tight">Partners y Alianzas</h1>
            <p className="text-slate-500 mt-1 text-base font-light">
              Configura acuerdos fijos, porcentuales o mixtos y descubre quién representa más para tu negocio.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex-1 lg:w-64 bg-white p-1.5 pl-4 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-[#27bea5]">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar partner..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 outline-none text-sm text-slate-700 bg-transparent"
            />
          </div>

          <button
            onClick={openNewModal}
            className="bg-[#1c2938] text-white px-5 py-3 rounded-2xl font-bold text-sm hover:bg-[#27bea5] transition-all flex items-center gap-2 shadow-lg hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" /> Nuevo Partner
          </button>
        </div>
      </div>

      {/* KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Partners Activos</span>
            <div className="w-9 h-9 rounded-xl bg-[#27bea5]/10 text-[#27bea5] flex items-center justify-center">
              <Handshake className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-[#1c2938]">{activePartnersCount}</p>
          <p className="text-xs text-slate-400 mt-1">{partners.length} registrados en total</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Volumen Vía Partners</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-[#1c2938]">
            {currencySymbol}{analytics.partnerGross.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-slate-400 mt-1">{analytics.partnerCount} operaciones registradas</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Comisiones a Partners</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-amber-600">
            {currencySymbol}{analytics.totalPartnerPayouts.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-slate-400 mt-1">Cuotas y % por pagar/pagados</p>
        </div>

        <div className="bg-gradient-to-br from-[#1c2938] to-slate-800 p-6 rounded-3xl text-white shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">Neto Para el Negocio</span>
            <div className="w-9 h-9 rounded-xl bg-[#27bea5]/20 text-[#27bea5] flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-white">
            {currencySymbol}{analytics.partnerNet.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-[#27bea5] font-semibold mt-1">
            Representa el {analytics.partnerSharePercent}% de tus ventas netas
          </p>
        </div>
      </div>

      {/* STATUS FILTER PILLS */}
      <div className="flex items-center gap-2">
        {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
              statusFilter === st
                ? 'bg-[#1c2938] text-white'
                : 'bg-white text-slate-500 border border-slate-100 hover:border-slate-200'
            }`}
          >
            {st === 'ALL' ? 'Todos' : st === 'ACTIVE' ? 'Activos' : 'Inactivos'}
          </button>
        ))}
      </div>

      {/* PARTNERS CARDS */}
      {filteredPartners.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredPartners.map((partner, index) => {
            const stat = partnerStatsMap.get(partner.id);
            const line = businessLines.find((l) => l.id === partner.defaultBusinessLineId);
            const isTop = index === 0 && (stat?.netRevenue || 0) > 0;
            const share = stat?.sharePercent || 0;

            return (
              <div
                key={partner.id}
                className={`bg-white rounded-[2rem] p-6 border transition-all duration-300 hover:shadow-lg flex flex-col justify-between gap-5 ${
                  isTop ? 'border-[#27bea5]/40 ring-1 ring-[#27bea5]/20' : 'border-slate-100'
                }`}
              >
                {/* TOP */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-black text-lg flex-shrink-0 shadow-sm"
                      style={{ backgroundColor: partner.color || '#3b82f6' }}
                    >
                      {partner.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#1c2938] truncate">{partner.name}</h3>
                        {isTop && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#27bea5]/15 text-[#27bea5]">
                            <Award className="w-3 h-3" /> #1 Mayor Aporte
                          </span>
                        )}
                        {partner.status === 'INACTIVE' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-400">
                            Inactivo
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {partner.category && (
                          <span className="text-[11px] font-semibold text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                            {partner.category}
                          </span>
                        )}
                        {line && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: line.color }} />
                            {line.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => openEditModal(partner)}
                      className="p-2 text-slate-400 hover:text-[#1c2938] hover:bg-slate-50 rounded-xl transition-colors"
                      title="Editar acuerdo"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(partner)}
                      className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* DEAL RULE BADGE */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        partner.flowType === 'INCOMING'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {partner.flowType === 'INCOMING' ? (
                        <><ArrowDownLeft className="w-3.5 h-3.5" /> Cobramos</>
                      ) : (
                        <><ArrowUpRight className="w-3.5 h-3.5" /> Pagamos</>
                      )}
                    </span>
                    <span className="text-xs font-bold text-[#1c2938]">
                      {formatPartnerDealSummary(partner, currencySymbol)}
                    </span>
                  </div>
                  {(partner.email || partner.phone) && (
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      {partner.email && <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> {partner.email}</span>}
                      {partner.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {partner.phone}</span>}
                    </div>
                  )}
                </div>

                {/* FINANCIAL CONTRIBUTION */}
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-slate-50/70">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Ventas</span>
                      <span className="text-base font-black text-[#1c2938]">{stat?.invoiceCount || 0}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/70">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Volumen Bruto</span>
                      <span className="text-base font-black text-[#1c2938]">
                        {currencySymbol}{(stat?.grossVolume || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#27bea5]/10">
                      <span className="block text-[10px] font-bold text-[#27bea5] uppercase">Neto Negocio</span>
                      <span className="text-base font-black text-[#1c2938]">
                        {currencySymbol}{(stat?.netRevenue || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </span>
                    </div>
                  </div>

                  {/* SHARE BAR */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-slate-400">Peso sobre ventas netas totales</span>
                      <span className="text-[#1c2938]">{share}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, share)}%`,
                          backgroundColor: partner.color || '#27bea5',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-20 text-center border-2 border-dashed border-slate-200 rounded-[2.5rem] bg-slate-50/50 flex flex-col items-center justify-center px-6">
          <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mb-5 shadow-sm text-[#27bea5]">
            <Handshake className="w-9 h-9" />
          </div>
          <h3 className="text-xl font-bold text-[#1c2938] mb-2">Aún no tienes partners configurados</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
            Registra tus agencias, revendedores o socios comerciales con su porcentaje o cuota fija para medir exactamente cuánto te representa cada uno.
          </p>
          <button
            onClick={openNewModal}
            className="px-6 py-3 rounded-2xl bg-[#1c2938] text-white font-bold text-sm hover:bg-[#27bea5] transition-colors flex items-center gap-2 shadow-md"
          >
            <Plus className="w-4 h-4" /> Crear Primer Partner
          </button>
        </div>
      )}

      {/* CREATE / EDIT PARTNER MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1c2938]/40 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-7 py-5 border-b border-slate-100 flex justify-between items-center flex-shrink-0">
              <div>
                <h3 className="font-bold text-[#1c2938] text-xl">
                  {editingPartner ? 'Editar Partner' : 'Nuevo Partner / Revendedor'}
                </h3>
                <p className="text-xs text-slate-400">Define el acuerdo comercial fijo, porcentual o mixto.</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-7 space-y-6 overflow-y-auto custom-scrollbar">
              {/* BASIC INFO */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Nombre del Partner *</label>
                  <input
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Ej: Inmobiliaria Costa del Este, Agencia Digital X..."
                    className="w-full p-3.5 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none font-bold text-[#1c2938]"
                    autoFocus
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Tipo / Rubro</label>
                  <select
                    value={formData.category || 'Agencia Marketing'}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none text-sm font-medium text-[#1c2938]"
                  >
                    {CATEGORY_PRESETS.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-[#27bea5]" /> Línea de Negocio Principal
                  </label>
                  <select
                    value={formData.defaultBusinessLineId || ''}
                    onChange={(e) => setFormData({ ...formData, defaultBusinessLineId: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none text-sm font-medium text-[#1c2938]"
                  >
                    <option value="">Cualquier línea</option>
                    {businessLines.map((line) => (
                      <option key={line.id} value={line.id}>{line.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* COMMERCIAL DEAL CONFIGURATION */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#1c2938] flex items-center gap-2">
                    <Percent className="w-4 h-4 text-[#27bea5]" /> Acuerdo Comercial
                  </h4>
                </div>

                {/* FLOW TYPE */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, flowType: 'OUTGOING' })}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      formData.flowType === 'OUTGOING'
                        ? 'bg-white border-blue-500 ring-2 ring-blue-500/20'
                        : 'bg-white/60 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-[#1c2938]">
                      <ArrowUpRight className="w-4 h-4 text-blue-600" /> Pagamos al Partner
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Ej: Agencia o revendedor al que le pagamos comisión o cuota por venta.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, flowType: 'INCOMING' })}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      formData.flowType === 'INCOMING'
                        ? 'bg-white border-emerald-500 ring-2 ring-emerald-500/20'
                        : 'bg-white/60 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-[#1c2938]">
                      <ArrowDownLeft className="w-4 h-4 text-emerald-600" /> Cobramos al Partner
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Ej: Partner inmobiliario al que le cobramos % de su comisión como socio tech.
                    </p>
                  </button>
                </div>

                {/* SCHEME TYPE */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Modalidad de Cálculo</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'PERCENTAGE', label: 'Solo %', desc: 'Ej: 20%' },
                      { id: 'FIXED', label: 'Cuota Fija', desc: 'Ej: $150' },
                      { id: 'MIXED_ALWAYS', label: 'Fijo + %', desc: 'Ambos siempre' },
                      { id: 'MIXED_THRESHOLD', label: 'Por Umbral', desc: '≥ monto % / < fijo' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, schemeType: opt.id as PartnerSchemeType })}
                        className={`p-2.5 rounded-xl border text-center transition-all ${
                          formData.schemeType === opt.id
                            ? 'bg-[#1c2938] text-white border-[#1c2938]'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <span className="block text-xs font-bold">{opt.label}</span>
                        <span className={`block text-[10px] mt-0.5 ${formData.schemeType === opt.id ? 'text-slate-300' : 'text-slate-400'}`}>
                          {opt.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* DYNAMIC NUMERIC INPUTS */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {formData.schemeType === 'MIXED_THRESHOLD' && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500">Si la venta es ≥ ({currencySymbol})</label>
                      <input
                        type="number"
                        value={formData.thresholdAmount ?? ''}
                        onChange={(e) => setFormData({ ...formData, thresholdAmount: parseFloat(e.target.value) || 0 })}
                        placeholder="1200"
                        className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-[#1c2938] outline-none focus:ring-2 focus:ring-[#27bea5]"
                      />
                    </div>
                  )}

                  {(formData.schemeType === 'PERCENTAGE' ||
                    formData.schemeType === 'MIXED_ALWAYS' ||
                    formData.schemeType === 'MIXED_THRESHOLD') && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500">
                        {formData.schemeType === 'MIXED_THRESHOLD' ? 'Aplicar Porcentaje (%)' : 'Porcentaje (%)'}
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={formData.percentageRate ?? ''}
                        onChange={(e) => setFormData({ ...formData, percentageRate: parseFloat(e.target.value) || 0 })}
                        placeholder="30"
                        className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-[#1c2938] outline-none focus:ring-2 focus:ring-[#27bea5]"
                      />
                    </div>
                  )}

                  {(formData.schemeType === 'FIXED' ||
                    formData.schemeType === 'MIXED_ALWAYS' ||
                    formData.schemeType === 'MIXED_THRESHOLD') && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500">
                        {formData.schemeType === 'MIXED_THRESHOLD'
                          ? `Si es menor, Cuota Fija (${currencySymbol})`
                          : `Cuota Fija (${currencySymbol})`}
                      </label>
                      <input
                        type="number"
                        value={formData.fixedAmount ?? ''}
                        onChange={(e) => setFormData({ ...formData, fixedAmount: parseFloat(e.target.value) || 0 })}
                        placeholder="150"
                        className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-[#1c2938] outline-none focus:ring-2 focus:ring-[#27bea5]"
                      />
                    </div>
                  )}
                </div>

                {/* LIVE QUICK SIMULATOR */}
                <div className="p-4 rounded-xl bg-[#1c2938] text-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#27bea5] flex items-center gap-1.5">
                      <Calculator className="w-3.5 h-3.5" /> Simulador Rápido
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[800, 1500, 5000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSimAmount(preset)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                            simAmount === preset ? 'bg-[#27bea5] text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {currencySymbol}{preset.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div>
                      <label className="block text-[10px] text-slate-400 uppercase font-bold mb-1">
                        {formData.flowType === 'INCOMING' ? 'Comisión Base Partner' : 'Monto de Venta'}
                      </label>
                      <input
                        type="number"
                        value={simAmount || ''}
                        onChange={(e) => setSimAmount(parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-white font-bold text-sm outline-none focus:border-[#27bea5]"
                      />
                    </div>
                    <div className="bg-white/5 rounded-lg p-2.5">
                      <span className="block text-[10px] text-slate-400 uppercase font-bold">
                        {formData.flowType === 'INCOMING' ? 'Lo que cobramos' : 'Pago al Partner'}
                      </span>
                      <span className="text-base font-black text-amber-300">
                        {currencySymbol}{simPreview.partnerAmount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                      <span className="block text-[10px] text-slate-400">{simPreview.ruleLabel}</span>
                    </div>
                    <div className="bg-[#27bea5]/15 border border-[#27bea5]/30 rounded-lg p-2.5">
                      <span className="block text-[10px] text-[#27bea5] uppercase font-bold">Neto Negocio</span>
                      <span className="text-base font-black text-white">
                        {currencySymbol}{simPreview.netForBusiness.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* OPTIONAL CONTACT & COLOR */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  value={formData.contactName || ''}
                  onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                  placeholder="Persona de contacto (opcional)"
                  className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#27bea5] focus:bg-white"
                />
                <input
                  value={formData.email || ''}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="Email (opcional)"
                  className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#27bea5] focus:bg-white"
                />
                <input
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="Teléfono (opcional)"
                  className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#27bea5] focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Color en Gráficas</label>
                  <div className="flex gap-2">
                    {PARTNER_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFormData({ ...formData, color: c })}
                        className={`w-7 h-7 rounded-full transition-transform ${
                          formData.color === c ? 'scale-110 ring-2 ring-offset-2 ring-[#1c2938]' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                {editingPartner && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.status === 'ACTIVE'}
                      onChange={(e) => setFormData({ ...formData, status: e.target.checked ? 'ACTIVE' : 'INACTIVE' })}
                      className="rounded text-[#27bea5] focus:ring-[#27bea5]"
                    />
                    Partner Activo
                  </label>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-5 bg-slate-50 border-t border-slate-100 flex gap-3 flex-shrink-0">
              <button
                onClick={() => setIsModalOpen(false)}
                className="flex-1 py-3 rounded-xl text-slate-500 font-bold hover:bg-slate-100 text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={!formData.name?.trim() || isSaving}
                className="flex-1 py-3 rounded-xl bg-[#1c2938] text-white font-bold hover:bg-[#27bea5] disabled:opacity-50 text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Guardar Partner
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PartnersDashboard;
