
import React, { useState } from 'react';
import { 
  Plus, Search, Edit2, Trash2, Tag, 
  Sparkles, Loader2, ArrowRight, TrendingUp, X,
  ShoppingBag, MoreVertical, Wand2, Info,
  AlignLeft, List, CalendarClock, Package, Check, Calculator, AlertCircle, Lock, Save,
  Layers, LayoutGrid, FolderKanban
} from 'lucide-react';
import { CatalogItem, PriceAnalysisResult, UserProfile, BusinessLine, BusinessLineImportance } from '../types';
import { analyzePriceMarket, enhanceProductDescription, AI_ERROR_BLOCKED } from '../services/geminiService';
import { BUSINESS_LINE_COLORS, BUSINESS_LINE_IMPORTANCE_META } from '../services/salesChannelsService';
import { useAlert } from './AlertSystem';

interface CatalogDashboardProps {
  items: CatalogItem[];
  userCountry: string;
  apiKey?: { gemini?: string; openai?: string }; 
  onSaveItem: (item: CatalogItem) => Promise<void>; // Updated type to Promise
  onDeleteItem: (id: string) => void;
  referenceHourlyRate?: number;
  currentUser?: UserProfile;
  salesChannelsEnabled?: boolean;
  businessLines?: BusinessLine[];
  onSaveBusinessLine?: (line: BusinessLine) => Promise<void>;
  onDeleteBusinessLine?: (id: string) => Promise<void>;
}

const CatalogDashboard: React.FC<CatalogDashboardProps> = ({
  items,
  userCountry,
  apiKey,
  onSaveItem,
  onDeleteItem,
  referenceHourlyRate,
  currentUser,
  salesChannelsEnabled = false,
  businessLines = [],
  onSaveBusinessLine,
  onDeleteBusinessLine
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLineFilter, setSelectedLineFilter] = useState<string>('ALL');
  const [groupByLine, setGroupByLine] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 12;
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Business Line Modal State
  const [isLineModalOpen, setIsLineModalOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<BusinessLine | null>(null);
  const [lineForm, setLineForm] = useState<Partial<BusinessLine>>({
    name: '',
    description: '',
    color: BUSINESS_LINE_COLORS[0],
    monthlyGoal: undefined,
  });
  const [isSavingLine, setIsSavingLine] = useState(false);

  React.useEffect(() => { setCurrentPage(1); }, [searchTerm, selectedLineFilter]);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  
  // Loading State for Save
  const [isSaving, setIsSaving] = useState(false);

  const alert = useAlert();

  // Check AI Access
  const hasAiAccess = !!apiKey?.gemini || !!apiKey?.openai;

  // Form State
  const [formData, setFormData] = useState<Partial<CatalogItem>>({ name: '', price: 0, cost: 0, description: '', isRecurring: false });
  const [descFormat, setDescFormat] = useState<'paragraph' | 'bullets'>('paragraph');
  
  // AI Analysis State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<PriceAnalysisResult | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false); 

  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (!salesChannelsEnabled || selectedLineFilter === 'ALL') return true;
    if (selectedLineFilter === 'UNASSIGNED') return !item.businessLineId;
    return item.businessLineId === selectedLineFilter;
  });

  const getLineById = (id?: string) => businessLines.find(l => l.id === id);

  const openNewLineModal = () => {
    setEditingLine(null);
    setLineForm({
      name: '',
      description: '',
      importance: undefined,
      color: BUSINESS_LINE_COLORS[businessLines.length % BUSINESS_LINE_COLORS.length],
      monthlyGoal: undefined,
    });
    setIsLineModalOpen(true);
  };

  const openEditLineModal = (line: BusinessLine) => {
    setEditingLine(line);
    setLineForm(line);
    setIsLineModalOpen(true);
  };

  const handleSaveLine = async () => {
    if (!lineForm.name?.trim() || !onSaveBusinessLine) return;
    setIsSavingLine(true);
    try {
      const payload: BusinessLine = editingLine
        ? { ...editingLine, ...lineForm, name: lineForm.name.trim() } as BusinessLine
        : {
            id: `bl_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            name: lineForm.name.trim(),
            description: lineForm.description?.trim() || '',
            importance: lineForm.importance || undefined,
            color: lineForm.color || BUSINESS_LINE_COLORS[0],
            monthlyGoal: lineForm.monthlyGoal ? Number(lineForm.monthlyGoal) : undefined,
            isActive: true,
          };
      await onSaveBusinessLine(payload);
      setIsLineModalOpen(false);
    } finally {
      setIsSavingLine(false);
    }
  };

  const handleDeleteLine = async (line: BusinessLine) => {
    if (!onDeleteBusinessLine) return;
    const confirmed = await alert.confirm({
      title: `¿Eliminar línea "${line.name}"?`,
      message: 'Los servicios/productos dentro de esta línea no se eliminarán, solo quedarán sin línea asignada.',
      confirmText: 'Sí, Eliminar',
      type: 'danger',
    });
    if (confirmed) {
      await onDeleteBusinessLine(line.id);
      if (selectedLineFilter === line.id) setSelectedLineFilter('ALL');
    }
  };

  const totalPages = Math.ceil(filteredItems.length / ITEMS_PER_PAGE);
  const currentItems = filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const handleEdit = (item: CatalogItem) => {
    setEditingItem(item);
    setFormData(item);
    setAnalysis(null);
    setIsModalOpen(true);
  };

  const handleAddNew = (defaultLineId?: string) => {
    setEditingItem(null);
    setFormData({
      name: '',
      price: 0,
      cost: 0,
      description: '',
      isRecurring: false,
      businessLineId: defaultLineId || (selectedLineFilter !== 'ALL' && selectedLineFilter !== 'UNASSIGNED' ? selectedLineFilter : undefined)
    });
    setAnalysis(null);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    const confirmed = await alert.confirm({
        title: '¿Eliminar ítem?',
        message: 'Este producto se eliminará de tu catálogo permanentemente.',
        confirmText: 'Sí, Eliminar',
        type: 'danger'
    });

    if (confirmed) {
      onDeleteItem(id);
    }
  };

  const handleSave = async () => {
    if (!formData.name || formData.price === undefined) return;
    setIsSaving(true);

    try {
        if (editingItem) {
          // Update Existing
          await onSaveItem({ ...editingItem, ...formData } as CatalogItem);
        } else {
          // Create New - Ensure ID is unique and string
          const newItem: CatalogItem = {
            id: `cat_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            name: formData.name,
            price: formData.price,
            cost: formData.cost,
            description: formData.description || '',
            isRecurring: formData.isRecurring,
            businessLineId: formData.businessLineId || undefined
          };
          await onSaveItem(newItem);
        }
        setIsModalOpen(false);
    } catch (e) {
        console.error("Failed to save item", e);
        // Error toast is handled in App.tsx
    } finally {
        setIsSaving(false);
    }
  };

  const handleAnalyzePrice = async () => {
    if (!formData.name) return;
    if (!hasAiAccess) { alert.addToast('warning', 'IA no configurada', "Configura tu API Key en Ajustes para usar esta función."); return; }
    
    setIsAnalyzing(true);
    setAnalysis(null);
    
    try {
        // Pass currentUser for profile-aware pricing
        const result = await analyzePriceMarket(formData.name, userCountry || 'Global', apiKey, currentUser);
        setAnalysis(result);
    } catch (e: any) {
        if (e.message === AI_ERROR_BLOCKED) {
            alert.addToast('error', 'Acceso Bloqueado', "API Key requerida.");
        }
    }
    setIsAnalyzing(false);
  };

  const handleEnhanceDescription = async () => {
    if (!formData.name || !formData.description) return;
    if (!hasAiAccess) { alert.addToast('warning', 'IA no configurada', "Configura tu API Key en Ajustes para usar esta función."); return; }

    setIsEnhancing(true);
    const improvedText = await enhanceProductDescription(formData.description, formData.name, descFormat, apiKey);
    setFormData(prev => ({ ...prev, description: improvedText }));
    setIsEnhancing(false);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-10 animate-in fade-in pb-12">
      
      {/* HEADER: Visceral - Clean & Welcoming */}
      <div className="flex flex-col md:flex-row justify-between items-end md:items-center gap-6 border-b border-slate-100 pb-6">
        <div>
          <h1 className="text-3xl font-bold text-[#1c2938] tracking-tight">Tu Portafolio de Valor</h1>
          <p className="text-slate-500 mt-1 text-lg font-light">Define y organiza lo que ofreces al mundo.</p>
        </div>
        
        <div className="flex items-center gap-4 w-full md:w-auto">
           {/* Reference Benchmark Badge */}
           {referenceHourlyRate && referenceHourlyRate > 0 && (
             <div className="hidden md:flex items-center gap-2 bg-blue-50 border border-blue-100 px-4 py-2 rounded-xl text-blue-700" title="Basado en tu calculadora de gastos">
               <Calculator className="w-4 h-4" />
               <div className="text-xs">
                 <span className="block font-bold uppercase tracking-wider opacity-70">Costo Base</span>
                 <span className="font-bold text-sm">${referenceHourlyRate.toFixed(0)}/hr</span>
               </div>
             </div>
           )}

           {/* Search Bar - Floating Pill */}
           <div className="flex-1 md:w-64 bg-white p-1.5 pl-4 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#27bea5] transition-all">
             <Search className="w-5 h-5 text-slate-400" />
             <input 
               type="text" 
               placeholder="Buscar..."
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
               className="flex-1 outline-none text-slate-700 font-medium bg-transparent"
             />
           </div>

           <button 
             onClick={() => handleAddNew()}
             className="bg-[#1c2938] text-white px-6 py-3.5 rounded-2xl font-bold hover:bg-[#27bea5] transition-all flex items-center gap-2 shadow-lg hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 group"
           >
             <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform" />
             <span className="hidden md:inline">Nuevo Ítem</span>
           </button>
        </div>
      </div>

      {/* OPTIONAL MODULE: BUSINESS LINES BAR */}
      {salesChannelsEnabled && (
        <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#27bea5]/10 text-[#27bea5] flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1c2938]">Líneas de Negocio</h2>
                <p className="text-xs text-slate-400">Agrupa tus productos y servicios por línea para medir qué genera más ingresos.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {businessLines.length > 0 && selectedLineFilter === 'ALL' && (
                <div className="flex bg-slate-100 p-1 rounded-xl">
                  <button
                    onClick={() => setGroupByLine(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${groupByLine ? 'bg-white text-[#1c2938] shadow-sm' : 'text-slate-500'}`}
                    title="Agrupar por línea de negocio"
                  >
                    <FolderKanban className="w-3.5 h-3.5" /> Por Línea
                  </button>
                  <button
                    onClick={() => setGroupByLine(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${!groupByLine ? 'bg-white text-[#1c2938] shadow-sm' : 'text-slate-500'}`}
                    title="Vista general"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" /> Todos
                  </button>
                </div>
              )}
              <button
                onClick={openNewLineModal}
                className="px-4 py-2 rounded-xl bg-[#27bea5]/10 text-[#27bea5] hover:bg-[#27bea5] hover:text-white text-xs font-bold transition-all flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Nueva Línea
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedLineFilter('ALL')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border ${
                selectedLineFilter === 'ALL'
                  ? 'bg-[#1c2938] text-white border-[#1c2938]'
                  : 'bg-slate-50 text-slate-600 border-slate-100 hover:border-slate-200'
              }`}
            >
              Todas ({items.length})
            </button>

            {businessLines.map((line) => {
              const count = items.filter((i) => i.businessLineId === line.id).length;
              const isSelected = selectedLineFilter === line.id;
              return (
                <div
                  key={line.id}
                  className={`group/pill inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                    isSelected
                      ? 'bg-[#1c2938] text-white border-[#1c2938]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <button
                    onClick={() => setSelectedLineFilter(line.id)}
                    className="flex items-center gap-2"
                  >
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: line.color }} />
                    <span>{line.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${isSelected ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      {count}
                    </span>
                  </button>
                  <button
                    onClick={() => openEditLineModal(line)}
                    className={`p-1 rounded-lg transition-colors ${isSelected ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-400 hover:text-[#1c2938] hover:bg-slate-100'}`}
                    title="Editar línea"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleDeleteLine(line)}
                    className={`p-1 rounded-lg transition-colors ${isSelected ? 'text-slate-300 hover:text-rose-300 hover:bg-white/10' : 'text-slate-400 hover:text-rose-500 hover:bg-rose-50'}`}
                    title="Eliminar línea"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {items.some((i) => !i.businessLineId) && (
              <button
                onClick={() => setSelectedLineFilter('UNASSIGNED')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border ${
                  selectedLineFilter === 'UNASSIGNED'
                    ? 'bg-[#1c2938] text-white border-[#1c2938]'
                    : 'bg-slate-50 text-slate-500 border-slate-100 hover:border-slate-200'
                }`}
              >
                Sin línea ({items.filter((i) => !i.businessLineId).length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* GROUPED VIEW BY BUSINESS LINE (WHEN ENABLED) */}
      {salesChannelsEnabled && groupByLine && selectedLineFilter === 'ALL' && businessLines.length > 0 ? (
        <div className="space-y-8">
          {businessLines.map((line) => {
            const lineItems = filteredItems.filter((i) => i.businessLineId === line.id);
            return (
              <div key={line.id} className="space-y-4">
                <div className="space-y-1 px-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="w-3.5 h-3.5 rounded-full shadow-sm" style={{ backgroundColor: line.color }} />
                      <h3 className="text-xl font-bold text-[#1c2938]">{line.name}</h3>
                      {line.importance && (
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${BUSINESS_LINE_IMPORTANCE_META[line.importance].badgeClass}`}>
                          {BUSINESS_LINE_IMPORTANCE_META[line.importance].shortLabel}
                        </span>
                      )}
                      <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2.5 py-0.5 rounded-full">
                        {lineItems.length} {lineItems.length === 1 ? 'ítem' : 'ítems'}
                      </span>
                      {line.monthlyGoal && line.monthlyGoal > 0 && (
                        <span className="text-xs font-semibold text-slate-500 bg-white border border-slate-200 px-2.5 py-0.5 rounded-full">
                          Meta: ${line.monthlyGoal.toLocaleString()}/mes
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => handleAddNew(line.id)}
                      className="text-xs font-bold text-[#27bea5] hover:text-[#1c2938] flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar a {line.name}
                    </button>
                  </div>
                  {line.description && (
                    <p className="text-xs text-slate-500 pl-6 max-w-3xl leading-relaxed">{line.description}</p>
                  )}
                </div>

                {lineItems.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {lineItems.map((item) => (
                      <div key={item.id} className="bg-white p-7 rounded-[2rem] shadow-sm hover:shadow-xl border border-slate-100 hover:border-[#27bea5]/30 transition-all duration-300 group relative flex flex-col hover:-translate-y-1">
                        <div className="flex justify-between items-start mb-4">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${item.isRecurring ? 'bg-purple-50 text-purple-500' : 'bg-slate-50 text-[#27bea5]'}`}>
                            {item.isRecurring ? <CalendarClock className="w-6 h-6" /> : <Tag className="w-6 h-6" />}
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleEdit(item)} className="p-2 text-slate-400 hover:text-[#1c2938] hover:bg-slate-50 rounded-xl transition-colors" title="Editar">
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDelete(item.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors" title="Eliminar">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <div className="flex-1">
                          <h4 className="text-lg font-bold text-[#1c2938] mb-1.5 leading-tight">{item.name}</h4>
                          <p className="text-sm text-slate-500 line-clamp-2 leading-relaxed font-light min-h-[40px]">
                            {item.description || 'Sin descripción detallada.'}
                          </p>
                        </div>
                        <div className="mt-5 pt-4 border-t border-slate-50 flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-lg">
                            {item.isRecurring ? 'Suscripción' : 'Pago Único'}
                          </span>
                          <span className="text-xl font-bold text-[#1c2938] tracking-tight">
                            ${item.price.toLocaleString()}
                            {item.isRecurring && <span className="text-xs text-slate-400 font-medium">/mes</span>}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 flex items-center justify-between">
                    <span className="text-sm text-slate-400">Aún no hay productos o servicios en esta línea.</span>
                    <button
                      onClick={() => handleAddNew(line.id)}
                      className="text-xs font-bold text-[#27bea5] hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Crear primero
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {filteredItems.some((i) => !i.businessLineId) && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 px-2">
                <span className="w-3.5 h-3.5 rounded-full bg-slate-300" />
                <h3 className="text-lg font-bold text-slate-500">Sin Línea Asignada</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredItems
                  .filter((i) => !i.businessLineId)
                  .map((item) => (
                    <div key={item.id} className="bg-white p-7 rounded-[2rem] shadow-sm hover:shadow-xl border border-slate-100 transition-all duration-300 group relative flex flex-col">
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center">
                          {item.isRecurring ? <CalendarClock className="w-6 h-6" /> : <Tag className="w-6 h-6" />}
                        </div>
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => handleEdit(item)} className="p-2 text-slate-400 hover:text-[#1c2938] hover:bg-slate-50 rounded-xl" title="Editar">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDelete(item.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl" title="Eliminar">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <h4 className="text-lg font-bold text-[#1c2938] mb-1.5">{item.name}</h4>
                      <p className="text-sm text-slate-500 line-clamp-2 flex-1 font-light">{item.description || 'Sin descripción.'}</p>
                      <div className="mt-5 pt-4 border-t border-slate-50 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase bg-slate-50 px-2 py-1 rounded-lg">Sin línea</span>
                        <span className="text-xl font-bold text-[#1c2938]">${item.price.toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      ) : (
      /* GRID LAYOUT */
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {currentItems.map(item => {
          const itemLine = salesChannelsEnabled ? getLineById(item.businessLineId) : undefined;
          return (
           <div key={item.id} className="bg-white p-8 rounded-[2rem] shadow-sm hover:shadow-xl border border-slate-50 hover:border-[#27bea5]/30 transition-all duration-300 group relative flex flex-col hover:-translate-y-1">
              
              {/* Top Row */}
              <div className="flex justify-between items-start mb-6">
                 <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${item.isRecurring ? 'bg-purple-50 text-purple-500' : 'bg-slate-50 text-[#27bea5]'}`}>
                    {item.isRecurring ? <CalendarClock className="w-7 h-7" /> : <Tag className="w-7 h-7" />}
                 </div>
                 
                 {/* Quick Actions (Appear on Hover) */}
                 <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity translate-x-2 group-hover:translate-x-0 duration-300">
                    <button onClick={() => handleEdit(item)} className="p-2.5 text-slate-400 hover:text-[#1c2938] hover:bg-slate-50 rounded-xl transition-colors" title="Editar">
                       <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(item.id)} className="p-2.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors" title="Eliminar">
                       <Trash2 className="w-4 h-4" />
                    </button>
                 </div>
              </div>
                     {/* Content */}
              <div className="flex-1">
                {itemLine && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-2 bg-slate-50 text-slate-600 border border-slate-100">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: itemLine.color }} />
                    {itemLine.name}
                  </span>
                )}
                <h3 className="text-xl font-bold text-[#1c2938] mb-2 leading-tight">{item.name}</h3>
                <p className="text-sm text-slate-500 line-clamp-3 leading-relaxed font-light min-h-[60px]">
                  {item.description || 'Sin descripción detallada. Agrega una para potenciar tus ventas.'}
                </p>
              </div>

              {/* Cost & Profit Info */}
              {item.cost !== undefined && item.cost > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-50 flex justify-between items-center text-xs">
                   <div className="text-slate-400 font-medium">
                      <span>Costo: </span>
                      <span className="font-bold text-slate-600">${item.cost.toLocaleString()}</span>
                   </div>
                   <div className="text-right">
                      <span className="text-[#27bea5] font-bold" title="Ganancia">
                         +${(item.price - item.cost).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-slate-300 mx-1">|</span>
                      <span className="text-indigo-600 font-bold" title="Margen">
                         {item.price > 0 ? `${(((item.price - item.cost) / item.price) * 100).toFixed(0)}%` : '0%'}
                      </span>
                   </div>
                </div>
              )}
              
              {/* Footer Price */}
              <div className="mt-6 pt-6 border-t border-slate-50 flex items-center justify-between">
                 <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-lg">
                   {item.isRecurring ? 'Suscripción' : 'Pago Único'}
                 </span>
                 <span className="text-2xl font-bold text-[#1c2938] tracking-tight">
                    ${item.price.toLocaleString()}
                    {item.isRecurring && <span className="text-sm text-slate-400 font-medium">/mes</span>}
                  </span>
              </div>
           </div>
          );
        })}

        {/* Empty State - Reflective: Encouraging */}
        {filteredItems.length === 0 && (
          <div className="col-span-full py-20 text-center border-2 border-dashed border-slate-200 rounded-[3rem] bg-slate-50/50 flex flex-col items-center justify-center">
             <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mb-6 shadow-sm">
               <Package className="w-10 h-10 text-slate-300" />
             </div>
             <h3 className="text-xl font-bold text-[#1c2938] mb-2">Tu portafolio está vacío</h3>
             <p className="text-slate-500 max-w-md mx-auto mb-8">
               El primer paso para vender es definir qué ofreces. Agrega tu primer producto o servicio profesional.
             </p>
             <button onClick={() => handleAddNew()} className="text-[#27bea5] font-bold hover:underline hover:text-[#1c2938] transition-colors flex items-center gap-2">
               Comenzar ahora <ArrowRight className="w-4 h-4" />
             </button>
          </div>
        )}
      </div>
      )}

      {(!salesChannelsEnabled || !groupByLine || selectedLineFilter !== 'ALL' || businessLines.length === 0) && totalPages > 1 && (
        <div className="flex justify-center items-center gap-4 pt-8 pb-4">
          <button 
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 disabled:opacity-50 hover:bg-slate-50 transition-colors shadow-sm"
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

      {/* MODAL - Visceral: Clean Studio Feel */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1c2938]/40 backdrop-blur-md animate-in fade-in duration-300">
           <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
              
              {/* Modal Header */}
              <div className="px-8 py-6 border-b border-slate-50 flex justify-between items-center bg-white flex-shrink-0">
                 <div>
                   <h3 className="font-bold text-[#1c2938] text-2xl tracking-tight">
                     {editingItem ? 'Editar Ítem' : 'Crear Nuevo'}
                   </h3>
                   <p className="text-slate-400 text-sm">Define los detalles de tu oferta</p>
                 </div>
                 <button onClick={() => setIsModalOpen(false)} className="p-3 hover:bg-slate-100 rounded-full text-slate-400 hover:text-[#1c2938] transition-colors">
                   <X className="w-6 h-6" />
                 </button>
              </div>

              {/* Modal Body */}
              <div className="p-8 space-y-8 overflow-y-auto custom-scrollbar">
                 
                 {/* NAME INPUT */}
                 <div className="space-y-3">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1">Nombre del Producto/Servicio</label>
                    <input 
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      placeholder="Ej: Diseño Web Corporativo, Consultoría Legal..."
                      className="w-full p-4 text-lg bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white focus:border-transparent outline-none transition-all placeholder:text-slate-300 font-medium text-[#1c2938]"
                      autoFocus
                    />
                 </div>

                 {/* BUSINESS LINE SELECTOR (OPTIONAL MODULE) */}
                 {salesChannelsEnabled && (
                   <div className="space-y-2">
                     <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1 flex items-center gap-1.5">
                       <Layers className="w-3.5 h-3.5 text-[#27bea5]" /> Línea de Negocio
                     </label>
                     <select
                       value={formData.businessLineId || ''}
                       onChange={(e) => setFormData({ ...formData, businessLineId: e.target.value || undefined })}
                       className="w-full p-3.5 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none font-medium text-[#1c2938]"
                     >
                       <option value="">Sin línea asignada</option>
                       {businessLines.map((line) => (
                         <option key={line.id} value={line.id}>
                           {line.name}
                         </option>
                       ))}
                     </select>
                   </div>
                 )}

                  {/* PRICE & COST SECTION */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     {/* SALE PRICE */}
                     <div className="space-y-3">
                        <div className="flex justify-between items-center ml-1">
                           <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Precio de Venta</label>
                        </div>
                        <div className="flex gap-2 items-stretch">
                           <div className="relative flex-1 group">
                              <span className="absolute left-4 top-4 text-slate-400 font-medium">$</span>
                              <input 
                                type="number"
                                value={formData.price || ''}
                                onChange={(e) => setFormData({...formData, price: parseFloat(e.target.value) || 0})}
                                className="w-full pl-8 p-4 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:bg-white focus:ring-[#27bea5] outline-none text-xl font-bold text-[#1c2938]"
                              />
                           </div>
                           
                           {/* AI PRICE BUTTON */}
                           <button 
                             onClick={handleAnalyzePrice}
                             disabled={!formData.name || isAnalyzing}
                             className={`px-3 py-3 rounded-2xl transition-all flex flex-col items-center justify-center gap-1 group shadow-lg min-w-[90px] ${
                                 hasAiAccess 
                                 ? 'bg-[#1c2938] text-white hover:bg-slate-800 disabled:opacity-50' 
                                 : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                             }`}
                             title={hasAiAccess ? "Consultar al mercado" : "Función Bloqueada (Falta API Key)"}
                           >
                             {isAnalyzing ? <Loader2 className="w-5 h-5 animate-spin" /> : (hasAiAccess ? <TrendingUp className="w-5 h-5 text-[#27bea5]" /> : <Lock className="w-4 h-4" />)}
                             <span className="text-[10px] font-bold opacity-80">Mercado</span>
                           </button>
                        </div>
                     </div>

                     {/* PRODUCT COST */}
                     <div className="space-y-3">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1">Costo Unitario</label>
                        <div className="relative group">
                           <span className="absolute left-4 top-4 text-slate-400 font-medium">$</span>
                           <input 
                             type="number"
                             value={formData.cost !== undefined ? formData.cost : ''}
                             onChange={(e) => setFormData({...formData, cost: parseFloat(e.target.value) || 0})}
                             placeholder="0.00"
                             className="w-full pl-8 p-4 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:bg-white focus:ring-[#27bea5] outline-none text-xl font-bold text-[#1c2938]"
                           />
                        </div>
                     </div>
                  </div>

                  {/* PROFIT & MARGIN CALCULATION PREVIEW */}
                  {((formData.price || 0) > 0 || (formData.cost || 0) > 0) && (
                     <div className="p-4 rounded-2xl bg-[#27bea5]/5 border border-[#27bea5]/20 grid grid-cols-2 gap-4 animate-in slide-in-from-top-2 text-[#1c2938]">
                        <div>
                           <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ganancia Estimada</span>
                           <span className="text-xl font-black text-[#27bea5]">
                              ${((formData.price || 0) - (formData.cost || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                           </span>
                        </div>
                        <div>
                           <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Margen de Ganancia</span>
                           <span className="text-xl font-black text-indigo-600">
                              {formData.price && formData.price > 0
                                ? `${(((formData.price - (formData.cost || 0)) / formData.price) * 100).toFixed(1)}%`
                                : '0.0%'}
                           </span>
                        </div>
                     </div>
                  )}

                  {/* PROFITABILITY WARNING */}
                  {referenceHourlyRate && (formData.price || 0) > 0 && (formData.price || 0) < referenceHourlyRate && (
                     <div className="flex items-start gap-3 p-3 bg-amber-50 text-amber-700 rounded-xl border border-amber-100 animate-in slide-in-from-top-2">
                        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                        <div className="text-sm">
                           <p className="font-bold">¡Atención! Este precio es bajo.</p>
                           <p className="opacity-90">Estás cobrando menos de tu costo hora calculado (${referenceHourlyRate.toFixed(0)}).</p>
                        </div>
                     </div>
                  )}

                  {/* RECURRING TOGGLE */}
                  <label className={`flex items-center gap-4 p-4 border rounded-2xl cursor-pointer transition-all ${formData.isRecurring ? 'border-[#27bea5] bg-[#27bea5]/5' : 'border-slate-100 hover:border-slate-200'}`}>
                     <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${formData.isRecurring ? 'bg-[#27bea5] text-white' : 'bg-slate-100 text-slate-400'}`}>
                        <CalendarClock className="w-5 h-5" />
                     </div>
                     <div className="flex-1">
                        <p className={`font-bold ${formData.isRecurring ? 'text-[#1c2938]' : 'text-slate-600'}`}>Venta Recurrente</p>
                        <p className="text-xs text-slate-400">Cobro mensual (Suscripción/Iguala)</p>
                     </div>
                     <div className="relative">
                        <input 
                          type="checkbox"
                          checked={formData.isRecurring || false}
                          onChange={(e) => setFormData({...formData, isRecurring: e.target.checked})}
                          className="peer sr-only"
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#27bea5]"></div>
                     </div>
                  </label>

                 {/* AI ANALYSIS RESULT (Card Style) */}
                 {analysis && (
                    <div className="relative overflow-hidden bg-gradient-to-br from-[#1c2938] to-slate-800 rounded-2xl p-6 text-white shadow-xl animate-in slide-in-from-top-4">
                       <div className="absolute top-0 right-0 w-32 h-32 bg-[#27bea5] rounded-full blur-[60px] opacity-20 -translate-y-1/2 translate-x-1/2"></div>
                       
                       <div className="relative z-10">
                          <div className="flex items-start gap-3 mb-4">
                             <div className="p-2 bg-white/10 rounded-lg text-[#27bea5]">
                               <Sparkles className="w-5 h-5" />
                             </div>
                             <div>
                                <p className="text-xs font-bold uppercase text-[#27bea5] tracking-widest mb-1">Inteligencia de Mercado (Panamá)</p>
                                <p className="text-sm text-slate-200 leading-relaxed max-w-md">{analysis.reasoning}</p>
                             </div>
                          </div>

                          <div className="flex items-center gap-3">
                             <div className="flex-1 bg-white/5 p-3 rounded-xl text-center border border-white/10">
                                <span className="block text-[10px] text-slate-400 uppercase font-bold">Mínimo</span>
                                <span className="font-bold text-lg text-white">${analysis.minPrice}</span>
                             </div>
                             <div className="flex-1 bg-[#27bea5]/20 p-3 rounded-xl text-center border border-[#27bea5]/50 ring-1 ring-[#27bea5]/30">
                                <span className="block text-[10px] text-[#27bea5] uppercase font-bold">Recomendado</span>
                                <span className="font-bold text-2xl text-white">${analysis.avgPrice}</span>
                             </div>
                             <div className="flex-1 bg-white/5 p-3 rounded-xl text-center border border-white/10">
                                <span className="block text-[10px] text-slate-400 uppercase font-bold">Máximo</span>
                                <span className="font-bold text-lg text-white">${analysis.maxPrice}</span>
                             </div>
                          </div>
                          
                          <button 
                            onClick={() => setFormData({...formData, price: analysis.avgPrice})}
                            className="w-full mt-4 py-2 text-xs font-bold text-[#27bea5] hover:text-white hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center gap-2"
                          >
                            <Check className="w-4 h-4" /> Aplicar Precio Recomendado
                          </button>
                       </div>
                    </div>
                 )}

                 {/* DESCRIPTION SECTION */}
                 <div className="space-y-3 pt-2">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-2">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1">Descripción de Venta</label>
                        <div className="group relative z-50">
                          <Info className="w-4 h-4 text-slate-300 cursor-help hover:text-[#27bea5] transition-colors" />
                          <div className="absolute bottom-full left-0 mb-2 w-64 p-4 bg-[#1c2938] text-white text-xs rounded-xl shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 leading-relaxed">
                             <p className="font-bold mb-1 text-[#27bea5]">💡 Tip de Copywriting</p>
                             Escribe características técnicas clave (ej. "RAM 16GB, SSD 512GB") y la IA redactará un texto persuasivo por ti.
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Format Toggle */}
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                           <button 
                             onClick={() => setDescFormat('paragraph')}
                             className={`p-2 rounded-lg transition-all ${descFormat === 'paragraph' ? 'bg-white text-[#1c2938] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                             title="Párrafo"
                           >
                             <AlignLeft className="w-4 h-4" />
                           </button>
                           <button 
                             onClick={() => setDescFormat('bullets')}
                             className={`p-2 rounded-lg transition-all ${descFormat === 'bullets' ? 'bg-white text-[#1c2938] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                             title="Lista"
                           >
                             <List className="w-4 h-4" />
                           </button>
                        </div>

                        {/* ENHANCE BUTTON */}
                        <button 
                          onClick={handleEnhanceDescription}
                          disabled={!formData.description || !formData.name || isEnhancing}
                          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-50 shadow-md shadow-teal-100 transition-all hover:-translate-y-0.5 active:translate-y-0 ${
                              hasAiAccess 
                              ? 'bg-[#27bea5] text-white hover:bg-[#22a890]'
                              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                          title={hasAiAccess ? "Mejorar con IA" : "Función Bloqueada (Falta API Key)"}
                        >
                           {isEnhancing ? <Loader2 className="w-3 h-3 animate-spin" /> : (hasAiAccess ? <Wand2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />)}
                           Mejorar
                        </button>
                      </div>
                    </div>
                    
                    <textarea 
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      placeholder="Ej: Mantenimiento preventivo, limpieza de filtros y carga de gas..."
                      className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none h-40 resize-none transition-all placeholder:text-slate-300 text-slate-700 leading-relaxed"
                    />
                 </div>
              </div>

              {/* Footer */}
              <div className="p-6 bg-white border-t border-slate-50 flex gap-4 flex-shrink-0">
                 <button 
                   onClick={() => setIsModalOpen(false)}
                   className="flex-1 py-4 text-slate-500 font-bold hover:bg-slate-50 rounded-2xl transition-colors"
                 >
                   Cancelar
                 </button>
                 <button 
                   onClick={handleSave}
                   disabled={isSaving}
                   className="flex-1 bg-[#1c2938] text-white py-4 rounded-2xl font-bold hover:bg-[#27bea5] shadow-xl hover:shadow-2xl hover:-translate-y-1 active:translate-y-0 transition-all duration-300 disabled:opacity-70 flex items-center justify-center gap-2"
                 >
                   {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                   {isSaving ? 'Guardando...' : 'Guardar Producto'}
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* BUSINESS LINE MODAL */}
      {isLineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1c2938]/40 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-7 py-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-[#1c2938] text-xl">
                  {editingLine ? 'Editar Línea de Negocio' : 'Nueva Línea de Negocio'}
                </h3>
                <p className="text-xs text-slate-400">Organiza tus servicios o productos por unidad.</p>
              </div>
              <button onClick={() => setIsLineModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-7 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Nombre</label>
                <input
                  value={lineForm.name || ''}
                  onChange={(e) => setLineForm({ ...lineForm, name: e.target.value })}
                  placeholder="Ej: Desarrollo Web, Real Estate Tech, Consultoría..."
                  className="w-full p-3.5 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none font-medium text-[#1c2938]"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Descripción y Contexto Estratégico (Opcional)
                </label>
                <textarea
                  rows={3}
                  value={lineForm.description || ''}
                  onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })}
                  placeholder="Describe qué incluye esta línea, tipo de cliente ideal, margen o rol en el crecimiento de tu empresa. La IA usará este contexto en tus Metas."
                  className="w-full p-3.5 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none text-sm text-slate-700 resize-none leading-relaxed"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Nivel de Importancia para la Empresa
                  </label>
                  <span className="text-[10px] text-slate-400">Opcional · Usado por IA</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {([
                    { id: undefined, label: 'Sin definir' },
                    { id: 'CORE' as BusinessLineImportance, label: 'Estratégica (Core)' },
                    { id: 'HIGH' as BusinessLineImportance, label: 'Alta' },
                    { id: 'MEDIUM' as BusinessLineImportance, label: 'Media' },
                    { id: 'LOW' as BusinessLineImportance, label: 'Complementaria' },
                  ]).map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setLineForm({ ...lineForm, importance: opt.id })}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all text-center ${
                        lineForm.importance === opt.id
                          ? 'bg-[#1c2938] text-white border-[#1c2938]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Meta Mensual (Opcional)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3.5 text-slate-400 font-bold">$</span>
                  <input
                    type="number"
                    value={lineForm.monthlyGoal ?? ''}
                    onChange={(e) => setLineForm({ ...lineForm, monthlyGoal: e.target.value ? parseFloat(e.target.value) : undefined })}
                    placeholder="Ej: 5000"
                    className="w-full pl-8 p-3.5 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#27bea5] focus:bg-white outline-none font-bold text-[#1c2938]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Color Identificador</label>
                <div className="flex flex-wrap gap-2.5">
                  {BUSINESS_LINE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setLineForm({ ...lineForm, color: c })}
                      className={`w-8 h-8 rounded-full transition-transform ${lineForm.color === c ? 'scale-110 ring-2 ring-offset-2 ring-[#1c2938]' : 'hover:scale-105'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="p-5 bg-slate-50 border-t border-slate-100 flex gap-3">
              <button
                onClick={() => setIsLineModalOpen(false)}
                className="flex-1 py-3 rounded-xl text-slate-500 font-bold hover:bg-slate-100 text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveLine}
                disabled={!lineForm.name?.trim() || isSavingLine}
                className="flex-1 py-3 rounded-xl bg-[#1c2938] text-white font-bold hover:bg-[#27bea5] disabled:opacity-50 text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {isSavingLine ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Guardar Línea
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CatalogDashboard;
