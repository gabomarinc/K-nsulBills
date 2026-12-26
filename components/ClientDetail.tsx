
import React, { useState, useMemo, useEffect } from 'react';
import { 
  ArrowLeft, Mail, MapPin, Building2, Crown, 
  Clock, CheckCircle2, FileText, FileBadge, 
  TrendingUp, Edit2, Calendar, Save, X, Phone,
  ExternalLink, Send, Wallet, Trash2, Tag, StickyNote, Plus, Check, Sparkles, CreditCard, Search, User, Building, Loader2, Handshake, ArrowUpRight, ArrowDownLeft
} from 'lucide-react';
import { Invoice, InvoiceStatus, DbClient, UserProfile, Partner, BusinessLine, PartnerFlowType, PartnerSchemeType } from '../types';
import { PARTNER_COLORS, formatPartnerDealSummary } from '../services/salesChannelsService';
import { useAlert } from './AlertSystem';
import MultiDocumentEmailModal from './MultiDocumentEmailModal';

interface ClientDetailProps {
  clientName: string;
  invoices: Invoice[];
  dbClientData?: DbClient; // NEW: Rich Data from DB
  onBack: () => void;
  onSelectInvoice: (invoice: Invoice) => void;
  onUpdateClientContact: (oldName: string, newContact: DbClient) => void;
  onCreateDocument?: (type: 'Invoice' | 'Quote', clientData: DbClient) => void; // Updated prop signature
  onDeleteClient?: (id: string, name: string) => void;
  onToggleVip?: (clientName: string, makeVip: boolean) => void;
  currencySymbol: string;
  stripeSecretKey?: string;
  issuer: UserProfile; // NEW
  onUpdateStatus?: (id: string, status: InvoiceStatus, extras?: Partial<Invoice>) => void;
  onSaveBatch?: (invoices: Invoice[]) => Promise<void>;
  salesChannelsEnabled?: boolean;
  partners?: Partner[];
  businessLines?: BusinessLine[];
  onSavePartner?: (partner: Partner) => Promise<void>;
  onDeletePartner?: (partnerId: string) => Promise<void>;
  onNavigatePartners?: () => void;
}

const ClientDetail: React.FC<ClientDetailProps> = ({ 
  clientName, 
  invoices, 
  dbClientData,
  onBack, 
  onSelectInvoice,
  onUpdateClientContact,
  onCreateDocument,
  onDeleteClient,
  onToggleVip,
  currencySymbol,
  stripeSecretKey,
  issuer, // NEW
  onUpdateStatus,
  onSaveBatch,
  salesChannelsEnabled = false,
  partners = [],
  businessLines = [],
  onSavePartner,
  onDeletePartner,
  onNavigatePartners
}) => {
  const alertSystem = useAlert();
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  // Linked Partner detection (by clientId or matching name)
  const linkedPartner = useMemo(() => {
    if (!salesChannelsEnabled) return undefined;
    return partners.find(
      p =>
        (dbClientData?.id && p.clientId === dbClientData.id) ||
        p.name.trim().toLowerCase() === clientName.trim().toLowerCase()
    );
  }, [salesChannelsEnabled, partners, dbClientData?.id, clientName]);

  const [isEditingPartner, setIsEditingPartner] = useState(false);
  const [isSavingPartner, setIsSavingPartner] = useState(false);
  const [partnerForm, setPartnerForm] = useState<{
    category: string;
    flowType: PartnerFlowType;
    schemeType: PartnerSchemeType;
    percentageRate: number;
    fixedAmount: number;
    thresholdAmount: number;
    defaultBusinessLineId: string;
  }>({
    category: 'Alianza Comercial',
    flowType: 'OUTGOING',
    schemeType: 'PERCENTAGE',
    percentageRate: 20,
    fixedAmount: 150,
    thresholdAmount: 1200,
    defaultBusinessLineId: '',
  });

  const openPartnerForm = () => {
    if (linkedPartner) {
      setPartnerForm({
        category: linkedPartner.category || 'Alianza Comercial',
        flowType: linkedPartner.flowType,
        schemeType: linkedPartner.schemeType,
        percentageRate: linkedPartner.percentageRate ?? 20,
        fixedAmount: linkedPartner.fixedAmount ?? 150,
        thresholdAmount: linkedPartner.thresholdAmount ?? 1200,
        defaultBusinessLineId: linkedPartner.defaultBusinessLineId || '',
      });
    } else {
      setPartnerForm({
        category: 'Alianza Comercial',
        flowType: 'OUTGOING',
        schemeType: 'PERCENTAGE',
        percentageRate: 20,
        fixedAmount: 150,
        thresholdAmount: 1200,
        defaultBusinessLineId: '',
      });
    }
    setIsEditingPartner(true);
  };

  const handleSaveClientAsPartner = async () => {
    if (!onSavePartner) return;
    setIsSavingPartner(true);
    try {
      const payload: Partner = linkedPartner
        ? {
            ...linkedPartner,
            clientId: linkedPartner.clientId || dbClientData?.id,
            name: clientName,
            email: clientData.email || linkedPartner.email,
            phone: clientData.phone || linkedPartner.phone,
            category: partnerForm.category,
            flowType: partnerForm.flowType,
            schemeType: partnerForm.schemeType,
            percentageRate: Number(partnerForm.percentageRate) || 0,
            fixedAmount: Number(partnerForm.fixedAmount) || 0,
            thresholdAmount: Number(partnerForm.thresholdAmount) || 0,
            defaultBusinessLineId: partnerForm.defaultBusinessLineId || undefined,
            status: 'ACTIVE',
          }
        : {
            id: `prt_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            clientId: dbClientData?.id,
            name: clientName,
            email: clientData.email || undefined,
            phone: clientData.phone || undefined,
            category: partnerForm.category,
            status: 'ACTIVE',
            color: PARTNER_COLORS[partners.length % PARTNER_COLORS.length],
            defaultBusinessLineId: partnerForm.defaultBusinessLineId || undefined,
            flowType: partnerForm.flowType,
            schemeType: partnerForm.schemeType,
            percentageRate: Number(partnerForm.percentageRate) || 0,
            fixedAmount: Number(partnerForm.fixedAmount) || 0,
            thresholdAmount: Number(partnerForm.thresholdAmount) || 0,
          };
      await onSavePartner(payload);
      setIsEditingPartner(false);
    } finally {
      setIsSavingPartner(false);
    }
  };

  const handleRemovePartnerRole = async () => {
    if (!linkedPartner || !onDeletePartner) return;
    const confirmed = await alertSystem.confirm({
      title: '¿Quitar rol de Partner?',
      message: `${clientName} seguirá existiendo como cliente con todo su historial, pero dejará de aparecer en tu lista de Partners.`,
      confirmText: 'Sí, Quitar Rol',
      cancelText: 'Cancelar',
      type: 'danger',
    });
    if (confirmed) {
      await onDeletePartner(linkedPartner.id);
      setIsEditingPartner(false);
    }
  };
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isSavingTag, setIsSavingTag] = useState(false);
  
  // Multi-selection state
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  
  // Local states for quick edits
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [newTag, setNewTag] = useState('');
  
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [isEditingStripeId, setIsEditingStripeId] = useState(false);
  const [tempNote, setTempNote] = useState('');

  // Editing Recurrence Plan States
  const [isEditingRecurrence, setIsEditingRecurrence] = useState(false);
  const [editRecFreq, setEditRecFreq] = useState<'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'BIMONTHLY' | 'QUARTERLY' | 'ANNUAL'>('MONTHLY');
  const [editRecType, setEditRecType] = useState<'Invoice' | 'Quote'>('Invoice');
  const [editRecAmount, setEditRecAmount] = useState(0);
  const [editRecCycles, setEditRecCycles] = useState(12);
  const [isSavingRecurrence, setIsSavingRecurrence] = useState(false);

  // Stripe Selector States
  const [showStripeSelector, setShowStripeSelector] = useState(false);
  const [stripeCustomers, setStripeCustomers] = useState<any[]>([]);
  const [isLoadingStripeCustomers, setIsLoadingStripeCustomers] = useState(false);
  const [stripeSearch, setStripeSearch] = useState('');

  // OPTIMISTIC STATE: To show changes immediately before DB refresh
  const [optimisticOverrides, setOptimisticOverrides] = useState<{
      tags?: string;
      notes?: string;
      email?: string;
      phone?: string;
      address?: string;
      taxId?: string;
      stripeCustomerId?: string; // NEW
  }>({});

  // Reset optimistic state when dbClientData actually updates from parent
  useEffect(() => {
      setOptimisticOverrides({});
  }, [dbClientData]);

  // Aggregate Client Data
  const { clientData, activeDocs, historyDocs, stats, recurringPlan } = useMemo(() => {
    const clientDocs = invoices.filter(i => 
      (dbClientData?.id && i.clientId === dbClientData.id) || 
      i.clientName.trim().toLowerCase() === clientName.trim().toLowerCase()
    );
    
    // Sort: Newest first
    clientDocs.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Extract latest contact info from most recent doc or DB
    const latestDoc: Partial<Invoice> = clientDocs[0] || {};
    
    // Stats: Total Invoiced Value (LTV based on Issued Invoices)
    const totalRevenue = clientDocs
      .filter(i => i.type === 'Invoice' && i.status !== 'Borrador' && i.status !== 'Rechazada')
      .reduce((acc, curr) => acc + curr.total, 0);

    // Stats: Total Quoted (For Prospects/Pipeline)
    const totalQuoted = clientDocs
      .filter(i => i.type === 'Quote' && i.status !== 'Rechazada')
      .reduce((acc, curr) => acc + curr.total, 0);
      
    const openQuotes = clientDocs.filter(i => i.type === 'Quote' && (i.status === 'Enviada' || i.status === 'Seguimiento' || i.status === 'Negociacion' || i.status === 'Creada'));
    const pendingInvoices = clientDocs.filter(i => i.type === 'Invoice' && (i.status === 'Enviada' || i.status === 'Seguimiento' || i.status === 'Creada'));
    
    const active = [...openQuotes, ...pendingInvoices].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const history = clientDocs.filter(d => !active.includes(d));

    // Determine status
    const isProspect = dbClientData?.status === 'PROSPECT' || (!dbClientData && clientDocs.length > 0 && !clientDocs.some(i => i.type === 'Invoice'));

    // Average revenue calculation across all client invoices
    const clientRevenues = new Map<string, number>();
    invoices.forEach(inv => {
      if (inv.type === 'Invoice' && inv.status !== 'Borrador' && inv.status !== 'Rechazada' && inv.clientName) {
        const key = inv.clientName.trim().toLowerCase();
        clientRevenues.set(key, (clientRevenues.get(key) || 0) + inv.total);
      }
    });
    const totalRevAcrossClients = Array.from(clientRevenues.values()).reduce((a, b) => a + b, 0);
    const avgRevPerClient = clientRevenues.size > 0 ? totalRevAcrossClients / clientRevenues.size : 0;

    // VIP Logic: Above Average Revenue OR manual VIP tag (unless NO_VIP)
    const rawTags = (optimisticOverrides.tags ?? dbClientData?.tags) || '';
    const clientTags = typeof rawTags === 'string'
      ? rawTags.split(',').map(t => t.trim().toUpperCase())
      : [];
    const hasVipTag = clientTags.includes('VIP');
    const hasNoVipTag = clientTags.includes('NO_VIP');
    const isAboveAverage = totalRevenue > avgRevPerClient && totalRevenue > 0;
    const isVip = hasVipTag || (!hasNoVipTag && isAboveAverage);

    let nextRecurringInvoice: Invoice | null = null;
    let configuredCycles = 1;
    
    const recurringDocs = clientDocs.filter(d => d.type === 'Invoice' && d.recurrence?.isRecurrent);
    if (recurringDocs.length > 0) {
      const sortedRecurring = recurringDocs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      nextRecurringInvoice = sortedRecurring[0];
      configuredCycles = nextRecurringInvoice.recurrence?.totalCycles || 1;
    }

    // MERGE: Optimistic > DB > Invoices > Default
    return {
      clientData: {
        name: clientName,
        email: optimisticOverrides.email ?? (dbClientData?.email || latestDoc.clientEmail || ''),
        taxId: optimisticOverrides.taxId ?? (dbClientData?.taxId || latestDoc.clientTaxId || ''),
        address: optimisticOverrides.address ?? (dbClientData?.address || latestDoc.clientAddress || ''),
        phone: optimisticOverrides.phone ?? (dbClientData?.phone || ''),
        tags: optimisticOverrides.tags ?? (dbClientData?.tags || ''),
        notes: optimisticOverrides.notes ?? (dbClientData?.notes || ''),
        stripeCustomerId: optimisticOverrides.stripeCustomerId ?? (dbClientData?.stripeCustomerId || ''),
      },
      activeDocs: active,
      historyDocs: history,
      recurringPlan: nextRecurringInvoice ? {
        nextInvoice: nextRecurringInvoice,
        remainingCycles: configuredCycles,
        frequency: nextRecurringInvoice.recurrence!.frequency
      } : null,
      stats: {
        totalRevenue,
        totalQuoted,
        docCount: clientDocs.length,
        isVip,
        isProspect,
        lastInteraction: latestDoc.date || new Date().toISOString()
      }
    };
  }, [invoices, clientName, dbClientData, optimisticOverrides]);

  // Edit State for Profile
  const [editForm, setEditForm] = useState(clientData);

  useEffect(() => {
    if (recurringPlan && !isEditingRecurrence) {
      setEditRecFreq(recurringPlan.frequency);
      setEditRecType(recurringPlan.nextInvoice.type as 'Invoice' | 'Quote');
      setEditRecAmount(recurringPlan.nextInvoice.total);
      setEditRecCycles(recurringPlan.remainingCycles);
    }
  }, [recurringPlan, isEditingRecurrence]);

  // Sync form when client changes (only if not editing)
  useEffect(() => {
    if (!isEditingProfile) {
        setEditForm(clientData);
    }
    // Fix: Only update tempNote if we are not currently editing it to avoid overwriting user input
    if (!isEditingNote) {
        setTempNote(clientData.notes || '');
    }
  }, [clientData, isEditingProfile, isEditingNote]);

  // --- STRIPE CUSTOMER FETCHING ---
  const fetchStripeCustomers = async () => {
      if (!stripeSecretKey) return;
      setIsLoadingStripeCustomers(true);
      try {
          const response = await fetch('/api/stripe-customers', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ stripeSecretKey })
          });
          const data = await response.json();
          if (data.success) {
              setStripeCustomers(data.customers);
          }
      } catch (err) {
          console.error('Error fetching Stripe customers:', err);
      } finally {
          setIsLoadingStripeCustomers(false);
      }
  };

  const filteredStripeCustomers = useMemo(() => {
      if (!stripeSearch) return stripeCustomers;
      const s = stripeSearch.toLowerCase();
      return stripeCustomers.filter(c => 
          c.name.toLowerCase().includes(s) || 
          c.email.toLowerCase().includes(s) || 
          c.id.toLowerCase().includes(s)
      );
  }, [stripeCustomers, stripeSearch]);

  // --- HANDLERS ---

  // 1. General Profile Save
  const handleProfileSave = async () => {
    setIsSavingProfile(true);
    try {
      const updatedProfile = {
        ...dbClientData, 
        id: dbClientData?.id,
        name: editForm.name || clientName,
        email: editForm.email,
        address: editForm.address,
        taxId: editForm.taxId,
        phone: editForm.phone,
        tags: clientData.tags,
        notes: tempNote || clientData.notes,
        stripeCustomerId: editForm.stripeCustomerId
      };

      // Optimistic Update
      setOptimisticOverrides(prev => ({
          ...prev,
          email: editForm.email,
          address: editForm.address,
          taxId: editForm.taxId,
          phone: editForm.phone,
          stripeCustomerId: editForm.stripeCustomerId
      }));

      await onUpdateClientContact(clientName, updatedProfile);
      setIsEditingProfile(false);
    } catch (err) {
      console.error("Error saving profile:", err);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveRecurrencePlan = async () => {
    if (!recurringPlan) return;
    setIsSavingRecurrence(true);
    try {
      const doc = recurringPlan.nextInvoice;
      const updatedDoc: Invoice = {
        ...doc,
        type: editRecType,
        total: editRecAmount,
        recurrence: {
          ...doc.recurrence!,
          frequency: editRecFreq,
          totalCycles: editRecCycles
        }
      };
      
      if (onUpdateStatus) {
        await onUpdateStatus(doc.id, doc.status, updatedDoc);
      }

      setIsEditingRecurrence(false);
    } catch (err) {
      console.error("Error updating recurring plan:", err);
    } finally {
      setIsSavingRecurrence(false);
    }
  };

  // 2. Tag Logic
  const handleAddTag = async () => {
    if (!newTag.trim()) {
        setIsAddingTag(false);
        return;
    }
    const currentTags = clientData.tags ? clientData.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
    if (!currentTags.includes(newTag.trim())) {
        const updatedTags = [...currentTags, newTag.trim()].join(',');
        setIsSavingTag(true);
        try {
          // Optimistic Update
          setOptimisticOverrides(prev => ({ ...prev, tags: updatedTags }));

          await onUpdateClientContact(clientName, {
              ...dbClientData,
              id: dbClientData?.id,
              name: clientData.name || clientName,
              email: clientData.email,
              address: clientData.address,
              phone: clientData.phone,
              taxId: clientData.taxId,
              notes: clientData.notes,
              tags: updatedTags
          });
        } catch (err) {
          console.error("Error adding tag:", err);
        } finally {
          setIsSavingTag(false);
        }
    }
    setNewTag('');
    setIsAddingTag(false);
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const currentTags = clientData.tags ? clientData.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
    const updatedTags = currentTags.filter(t => t !== tagToRemove).join(',');
    
    setIsSavingTag(true);
    try {
      // Optimistic Update
      setOptimisticOverrides(prev => ({ ...prev, tags: updatedTags }));

      await onUpdateClientContact(clientName, {
          ...dbClientData,
          id: dbClientData?.id,
          name: clientData.name || clientName,
          email: clientData.email,
          address: clientData.address,
          phone: clientData.phone,
          taxId: clientData.taxId,
          notes: clientData.notes,
          tags: updatedTags
      });
    } catch (err) {
      console.error("Error removing tag:", err);
    } finally {
      setIsSavingTag(false);
    }
  };

  // 3. Note Logic
  const handleNoteSave = async () => {
    setIsSavingNote(true);
    try {
      // Optimistic Update
      setOptimisticOverrides(prev => ({ ...prev, notes: tempNote }));

      await onUpdateClientContact(clientName, {
          ...dbClientData,
          id: dbClientData?.id,
          name: clientData.name || clientName,
          email: clientData.email,
          address: clientData.address,
          phone: clientData.phone,
          taxId: clientData.taxId,
          tags: clientData.tags,
          notes: tempNote
      });
      setIsEditingNote(false);
    } catch (err) {
      console.error("Error saving note:", err);
    } finally {
      setIsSavingNote(false);
    }
  };

  const getStatusColor = (status: InvoiceStatus) => {
    switch(status) {
      case 'Aceptada': return 'text-green-600 bg-green-50 border-green-100';
      case 'Pagada': return 'text-green-600 bg-green-50 border-green-100';
      case 'Abonada': return 'text-indigo-600 bg-indigo-50 border-indigo-100';
      case 'Negociacion': return 'text-purple-600 bg-purple-50 border-purple-100';
      case 'Rechazada': return 'text-red-600 bg-red-50 border-red-100';
      case 'Incobrable': return 'text-red-600 bg-red-50 border-red-100';
      case 'PendingSync': return 'text-amber-600 bg-amber-50 border-amber-100';
      default: return 'text-blue-600 bg-blue-50 border-blue-100';
    }
  };

  return (
    <div className="max-w-6xl mx-auto h-full animate-in slide-in-from-right-4 duration-300">
      
      {/* HEADER: VISCERAL & IDENTITY */}
      <div className="relative mb-8 group">
        <div className={`absolute inset-0 rounded-[2.5rem] opacity-10 transition-colors duration-500 ${stats.isVip ? 'bg-amber-400' : 'bg-slate-800'}`}></div>
        <div className={`relative bg-white rounded-[2.5rem] p-8 border shadow-xl overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-6 ${stats.isVip ? 'border-amber-100' : 'border-slate-100'}`}>
           
           {/* Decor */}
           <div className={`absolute top-0 right-0 w-64 h-64 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/2 opacity-20 pointer-events-none ${stats.isVip ? 'bg-amber-400' : 'bg-blue-600'}`}></div>

           <div className="flex items-center gap-6 relative z-10">
              <button onClick={onBack} className="p-3 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-colors">
                 <ArrowLeft className="w-6 h-6 text-slate-500" />
              </button>
              
              <div className="flex items-center gap-4">
                 <div className={`w-16 h-16 rounded-[1.2rem] flex items-center justify-center text-2xl font-bold shadow-sm ${stats.isVip ? 'bg-gradient-to-br from-amber-100 to-amber-200 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                    {stats.isVip ? <Crown className="w-8 h-8 fill-amber-700" /> : clientName.substring(0,2).toUpperCase()}
                 </div>
                 <div>
                    <h1 className="text-3xl font-bold text-[#1c2938] flex items-center gap-3">
                       {clientName}
                        {onToggleVip ? (
                          <button
                            type="button"
                            onClick={() => onToggleVip(clientName, !stats.isVip)}
                            title={stats.isVip ? "Quitar estado VIP" : "Marcar como VIP"}
                            className={`text-xs px-2.5 py-1 rounded-lg border uppercase tracking-widest font-bold flex items-center gap-1 transition-all ${
                              stats.isVip
                                ? 'bg-amber-100 text-amber-700 border-amber-300 hover:bg-amber-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300'
                            }`}
                          >
                            <Crown className={`w-3.5 h-3.5 ${stats.isVip ? 'fill-amber-700' : ''}`} />
                            {stats.isVip ? 'VIP' : 'Hacer VIP'}
                          </button>
                        ) : (
                          stats.isVip && <span className="bg-amber-100 text-amber-700 text-xs px-2 py-1 rounded-lg border border-amber-200 uppercase tracking-widest font-bold flex items-center gap-1"><Crown className="w-3 h-3" /> VIP</span>
                        )}
                       {stats.isProspect && <span className="bg-purple-100 text-purple-700 text-xs px-2 py-1 rounded-lg border border-purple-200 uppercase tracking-widest font-bold flex items-center gap-1"><Sparkles className="w-3 h-3" /> Prospecto</span>}
                       {salesChannelsEnabled && onSavePartner && (
                         <button
                           type="button"
                           onClick={openPartnerForm}
                           title={linkedPartner ? 'Editar acuerdo de Partner' : 'Marcar este cliente también como Partner'}
                           className={`text-xs px-2.5 py-1 rounded-lg border uppercase tracking-widest font-bold flex items-center gap-1 transition-all ${
                             linkedPartner
                               ? 'bg-[#27bea5]/15 text-[#27bea5] border-[#27bea5]/40 hover:bg-[#27bea5]/25'
                               : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-[#27bea5]/10 hover:text-[#27bea5] hover:border-[#27bea5]/30'
                           }`}
                         >
                           <Handshake className="w-3.5 h-3.5" />
                           {linkedPartner ? 'Partner' : 'Hacer Partner'}
                         </button>
                       )}
                    </h1>
                    <div className="flex items-center gap-4 text-sm text-slate-500 mt-1">
                       <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Última actividad: {new Date(stats.lastInteraction).toLocaleDateString()}</span>
                       <span>•</span>
                       <span>{stats.docCount} Documentos</span>
                    </div>
                 </div>
              </div>
           </div>

           <div className="text-right relative z-10">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                  {stats.isProspect ? 'Proyección (Pipeline)' : 'Valor de Vida (LTV)'}
              </p>
              <h2 className="text-4xl font-bold text-[#1c2938] tracking-tight">
                  {currencySymbol}{stats.isProspect ? stats.totalQuoted.toLocaleString() : stats.totalRevenue.toLocaleString()}
              </h2>
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
         
         {/* LEFT COLUMN: CONTACT & INFO */}
         <div className="lg:col-span-1 space-y-6">
            
            {/* CONTACT CARD */}
            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm relative overflow-hidden">
               <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-[#1c2938] flex items-center gap-2">
                     <Building2 className="w-5 h-5 text-slate-400" /> Perfil
                     {isSavingProfile && (
                       <span className="text-[10px] bg-emerald-50 text-[#27bea5] px-2 py-0.5 rounded-full font-bold border border-emerald-100 flex items-center gap-1 animate-pulse">
                         <Loader2 className="w-3 h-3 animate-spin" /> Guardando...
                       </span>
                     )}
                  </h3>
                  <div className="flex items-center gap-2">
                      {onDeleteClient && dbClientData?.id && (
                          <button 
                            onClick={() => onDeleteClient(dbClientData.id as string, clientName)}
                            className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all"
                            title="Eliminar Cliente"
                            disabled={isSavingProfile}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                      )}
                      <button 
                        onClick={() => setIsEditingProfile(!isEditingProfile)}
                        disabled={isSavingProfile}
                        className={`p-2 rounded-xl transition-all ${isEditingProfile ? 'bg-slate-100 text-[#1c2938]' : 'text-slate-400 hover:text-[#27bea5] hover:bg-slate-50'}`}
                      >
                         {isEditingProfile ? <X className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                      </button>
                  </div>
               </div>

               <div className="space-y-5">
                  {/* Name */}
                  {isEditingProfile && (
                     <div className="group">
                        <label className="text-[10px] uppercase font-bold text-[#27bea5] tracking-wider flex items-center gap-1 mb-1">
                           Nombre Comercial
                        </label>
                        <input 
                           value={editForm.name}
                           onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                           className="w-full p-2 bg-slate-50 border rounded-lg text-sm outline-none focus:border-[#27bea5]"
                           disabled={isSavingProfile}
                        />
                     </div>
                  )}

                  {/* Email */}
                  <div className="group">
                     <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1 mb-1">
                        <Mail className="w-3 h-3" /> Email
                     </label>
                     {isEditingProfile ? (
                        <input 
                          value={editForm.email}
                          onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                          className="w-full p-2 bg-slate-50 border rounded-lg text-sm outline-none focus:border-[#27bea5]"
                          disabled={isSavingProfile}
                        />
                     ) : (
                        <div className="flex justify-between items-center">
                           <p className="font-medium text-[#1c2938] truncate">{clientData.email || 'No registrado'}</p>
                           {clientData.email && <a href={`mailto:${clientData.email}`} className="opacity-0 group-hover:opacity-100 p-1.5 bg-slate-50 hover:bg-blue-50 text-blue-500 rounded-lg transition-all"><Send className="w-3 h-3" /></a>}
                        </div>
                     )}
                  </div>

                  {/* Phone */}
                  <div className="group">
                     <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1 mb-1">
                        <Phone className="w-3 h-3" /> Teléfono
                     </label>
                     {isEditingProfile ? (
                        <input 
                          value={editForm.phone}
                          onChange={(e) => setEditForm({...editForm, phone: e.target.value})}
                          className="w-full p-2 bg-slate-50 border rounded-lg text-sm outline-none focus:border-[#27bea5]"
                          placeholder="+507 6000-0000"
                          disabled={isSavingProfile}
                        />
                     ) : (
                        <div className="flex justify-between items-center">
                           <p className="font-medium text-[#1c2938] truncate">{clientData.phone || 'No registrado'}</p>
                        </div>
                     )}
                  </div>

                  {/* Tax ID */}
                  <div>
                     <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1 mb-1">
                        <FileText className="w-3 h-3" /> ID Fiscal
                     </label>
                     {isEditingProfile ? (
                        <input 
                          value={editForm.taxId}
                          onChange={(e) => setEditForm({...editForm, taxId: e.target.value})}
                          className="w-full p-2 bg-slate-50 border rounded-lg text-sm outline-none focus:border-[#27bea5]"
                          disabled={isSavingProfile}
                        />
                     ) : (
                        <p className="font-mono font-bold text-slate-600 bg-slate-50 px-2 py-1 rounded inline-block text-sm">{clientData.taxId || 'N/A'}</p>
                     )}
                  </div>

                  {/* Address */}
                  <div>
                     <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1 mb-1">
                        <MapPin className="w-3 h-3" /> Dirección
                     </label>
                     {isEditingProfile ? (
                        <textarea 
                          value={editForm.address}
                          onChange={(e) => setEditForm({...editForm, address: e.target.value})}
                          className="w-full p-2 bg-slate-50 border rounded-lg text-sm outline-none focus:border-[#27bea5] h-20 resize-none"
                          disabled={isSavingProfile}
                        />
                     ) : (
                        <p className="text-sm text-slate-500 leading-relaxed">{clientData.address || 'No registrada'}</p>
                     )}
                  </div>

                  {isEditingProfile && (
                     <div className="flex flex-col gap-3 mt-4">
                        <button 
                          onClick={handleProfileSave}
                          disabled={isSavingProfile}
                          className="w-full py-3 bg-[#1c2938] text-white rounded-xl font-bold text-sm hover:bg-[#27bea5] transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-75 disabled:cursor-not-allowed"
                        >
                           {isSavingProfile ? (
                              <>
                                 <Loader2 className="w-4 h-4 animate-spin" /> Guardando en Servidor...
                              </>
                           ) : (
                              <>
                                 <Save className="w-4 h-4" /> Guardar Perfil
                              </>
                           )}
                        </button>
                     </div>
                  )}
               </div>
            </div>

            {/* OPTIONAL MODULE: PARTNER ROLE CARD */}
            {salesChannelsEnabled && onSavePartner && (
              <div className={`bg-white p-6 rounded-[2rem] border shadow-sm space-y-4 transition-all ${linkedPartner ? 'border-[#27bea5]/40' : 'border-slate-100'}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#1c2938] flex items-center gap-2 text-sm uppercase tracking-wider">
                    <Handshake className={`w-4 h-4 ${linkedPartner ? 'text-[#27bea5]' : 'text-slate-400'}`} />
                    Rol de Partner
                  </h3>
                  {linkedPartner && !isEditingPartner && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#27bea5]/15 text-[#27bea5]">
                      Activo
                    </span>
                  )}
                </div>

                {!isEditingPartner ? (
                  linkedPartner ? (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            linkedPartner.flowType === 'INCOMING' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                          }`}>
                            {linkedPartner.flowType === 'INCOMING' ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                            {linkedPartner.flowType === 'INCOMING' ? 'Cobramos' : 'Pagamos'}
                          </span>
                          {linkedPartner.category && (
                            <span className="text-[10px] font-semibold text-slate-400">{linkedPartner.category}</span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-[#1c2938]">
                          {formatPartnerDealSummary(linkedPartner, currencySymbol)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={openPartnerForm}
                          className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#1c2938] text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Editar acuerdo
                        </button>
                        {onNavigatePartners && (
                          <button
                            type="button"
                            onClick={onNavigatePartners}
                            className="py-2 px-3 rounded-xl bg-[#27bea5]/10 hover:bg-[#27bea5]/20 text-[#27bea5] text-xs font-bold transition-colors"
                          >
                            Ver panel
                          </button>
                        )}
                      </div>

                      {onDeletePartner && (
                        <button
                          type="button"
                          onClick={handleRemovePartnerRole}
                          className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-rose-500 transition-colors"
                        >
                          Quitar rol de Partner
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-500 leading-relaxed">
                        ¿Este cliente también revende, refiere o comparte ingresos contigo? Márcalo como Partner para configurar su comisión o cuota fija.
                      </p>
                      <button
                        type="button"
                        onClick={openPartnerForm}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#1c2938] hover:bg-[#27bea5] text-white text-xs font-bold transition-colors flex items-center justify-center gap-2"
                      >
                        <Handshake className="w-4 h-4" /> Marcar como Partner
                      </button>
                    </div>
                  )
                ) : (
                  <div className="space-y-3 animate-in fade-in">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPartnerForm({ ...partnerForm, flowType: 'OUTGOING' })}
                        className={`p-2 rounded-xl border text-[11px] font-bold transition-all ${
                          partnerForm.flowType === 'OUTGOING'
                            ? 'bg-blue-50 border-blue-400 text-blue-700'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        Pagamos
                      </button>
                      <button
                        type="button"
                        onClick={() => setPartnerForm({ ...partnerForm, flowType: 'INCOMING' })}
                        className={`p-2 rounded-xl border text-[11px] font-bold transition-all ${
                          partnerForm.flowType === 'INCOMING'
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        Cobramos
                      </button>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Modalidad</label>
                      <select
                        value={partnerForm.schemeType}
                        onChange={(e) => setPartnerForm({ ...partnerForm, schemeType: e.target.value as PartnerSchemeType })}
                        className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#1c2938] outline-none focus:border-[#27bea5]"
                      >
                        <option value="PERCENTAGE">Solo Porcentaje (%)</option>
                        <option value="FIXED">Cuota Fija ({currencySymbol})</option>
                        <option value="MIXED_ALWAYS">Mixto (Fijo + %)</option>
                        <option value="MIXED_THRESHOLD">Por Umbral (≥ monto % / &lt; fijo)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {partnerForm.schemeType === 'MIXED_THRESHOLD' && (
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Si venta ≥ ({currencySymbol})</label>
                          <input
                            type="number"
                            value={partnerForm.thresholdAmount}
                            onChange={(e) => setPartnerForm({ ...partnerForm, thresholdAmount: parseFloat(e.target.value) || 0 })}
                            className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#1c2938] outline-none focus:border-[#27bea5]"
                          />
                        </div>
                      )}
                      {partnerForm.schemeType !== 'FIXED' && (
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Porcentaje %</label>
                          <input
                            type="number"
                            step="0.5"
                            value={partnerForm.percentageRate}
                            onChange={(e) => setPartnerForm({ ...partnerForm, percentageRate: parseFloat(e.target.value) || 0 })}
                            className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#1c2938] outline-none focus:border-[#27bea5]"
                          />
                        </div>
                      )}
                      {partnerForm.schemeType !== 'PERCENTAGE' && (
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Cuota Fija ({currencySymbol})</label>
                          <input
                            type="number"
                            value={partnerForm.fixedAmount}
                            onChange={(e) => setPartnerForm({ ...partnerForm, fixedAmount: parseFloat(e.target.value) || 0 })}
                            className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#1c2938] outline-none focus:border-[#27bea5]"
                          />
                        </div>
                      )}
                    </div>

                    {businessLines.length > 0 && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Línea Principal</label>
                        <select
                          value={partnerForm.defaultBusinessLineId}
                          onChange={(e) => setPartnerForm({ ...partnerForm, defaultBusinessLineId: e.target.value })}
                          className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#1c2938] outline-none focus:border-[#27bea5]"
                        >
                          <option value="">Cualquier línea</option>
                          {businessLines.map((l) => (
                            <option key={l.id} value={l.id}>{l.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingPartner(false)}
                        className="flex-1 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveClientAsPartner}
                        disabled={isSavingPartner}
                        className="flex-1 py-2 rounded-xl bg-[#27bea5] hover:bg-[#20a08a] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {isSavingPartner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Guardar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAGS CARD (OPERATIONAL) */}
            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm relative overflow-hidden">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-[#1c2938] flex items-center gap-2 text-sm uppercase tracking-wider">
                        <Tag className="w-4 h-4 text-slate-400" /> Etiquetas
                        {isSavingTag && <Loader2 className="w-3 h-3 animate-spin text-[#27bea5]" />}
                    </h3>
                </div>
                
                <div className="flex flex-wrap gap-2 items-center">
                    {clientData.tags ? clientData.tags.split(',').filter(Boolean).map((tag, idx) => (
                        <span key={idx} className="pl-3 pr-1 py-1 bg-slate-100 text-slate-600 rounded-full text-xs font-bold border border-slate-200 flex items-center gap-1 group">
                            {tag.trim()}
                            <button 
                                onClick={() => handleRemoveTag(tag.trim())}
                                disabled={isSavingTag}
                                className="p-0.5 rounded-full hover:bg-slate-300 hover:text-red-500 transition-colors disabled:opacity-50"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </span>
                    )) : (
                        <p className="text-xs text-slate-400 italic">Sin etiquetas.</p>
                    )}

                    {/* Quick Add Tag */}
                    {isAddingTag ? (
                        <div className="flex items-center gap-1 animate-in fade-in slide-in-from-right-4">
                            <input 
                                value={newTag}
                                onChange={(e) => setNewTag(e.target.value)}
                                className="w-24 px-2 py-1 text-xs bg-white border border-[#27bea5] rounded-lg outline-none focus:ring-1 focus:ring-[#27bea5]"
                                placeholder="Nueva..."
                                onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                                disabled={isSavingTag}
                                autoFocus
                            />
                            <button onClick={handleAddTag} disabled={isSavingTag} className="p-1 bg-[#27bea5] text-white rounded-full hover:scale-110 transition-transform disabled:opacity-50">
                                {isSavingTag ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                            </button>
                            <button onClick={() => setIsAddingTag(false)} disabled={isSavingTag} className="p-1 bg-slate-200 text-slate-500 rounded-full hover:bg-slate-300 transition-colors disabled:opacity-50">
                                <X className="w-3 h-3" />
                            </button>
                        </div>
                    ) : (
                        <button 
                            onClick={() => setIsAddingTag(true)}
                            disabled={isSavingTag}
                            className="p-1 rounded-full border border-dashed border-slate-300 text-slate-400 hover:text-[#27bea5] hover:border-[#27bea5] transition-all disabled:opacity-50"
                            title="Agregar etiqueta"
                        >
                            <Plus className="w-3 h-3" />
                        </button>
                    )}
                </div>
            </div>

            {/* NOTES CARD (OPERATIONAL) */}
            <div className="bg-amber-50 p-6 rounded-[2rem] border border-amber-100 shadow-sm relative overflow-hidden group">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-amber-800 flex items-center gap-2 text-sm uppercase tracking-wider">
                        <StickyNote className="w-4 h-4" /> Notas Internas
                        {isSavingNote && <Loader2 className="w-3 h-3 animate-spin text-amber-600" />}
                    </h3>
                    {!isEditingNote && (
                        <button 
                            onClick={() => setIsEditingNote(true)}
                            className="text-amber-600 hover:text-amber-900 p-1 rounded-lg hover:bg-amber-100 transition-colors opacity-0 group-hover:opacity-100"
                        >
                            <Edit2 className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
                
                {isEditingNote ? (
                    <div className="animate-in fade-in">
                        <textarea 
                           value={tempNote}
                           onChange={(e) => setTempNote(e.target.value)}
                           className="w-full p-3 bg-white/80 border border-amber-200 rounded-xl text-sm outline-none focus:border-amber-400 h-24 resize-none text-amber-900 mb-2"
                           placeholder="Preferencias, recordatorios..."
                           disabled={isSavingNote}
                           autoFocus
                        />
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setIsEditingNote(false)} disabled={isSavingNote} className="text-xs font-bold text-amber-700 hover:bg-amber-100 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">Cancelar</button>
                            <button onClick={handleNoteSave} disabled={isSavingNote} className="text-xs font-bold bg-amber-500 text-white px-3 py-1.5 rounded-lg hover:bg-amber-600 transition-colors shadow-sm disabled:opacity-75 flex items-center gap-1.5">
                                {isSavingNote && <Loader2 className="w-3 h-3 animate-spin" />}
                                {isSavingNote ? 'Guardando...' : 'Guardar Nota'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <p 
                        className="text-sm text-amber-900 leading-relaxed whitespace-pre-wrap cursor-pointer hover:bg-amber-100/50 p-1 -m-1 rounded transition-colors"
                        onClick={() => setIsEditingNote(true)}
                        title="Clic para editar"
                    >
                        {clientData.notes || <span className="italic text-amber-700/50">Escribe aquí notas privadas sobre el cliente...</span>}
                    </p>
                )}
            </div>

            {/* RECURRING PLAN CARD */}
            {recurringPlan && (
                <div className="bg-emerald-50 p-6 rounded-[2rem] border border-emerald-100 shadow-sm relative overflow-hidden group">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-bold text-emerald-800 flex items-center gap-2 text-sm uppercase tracking-wider">
                            <Clock className="w-4 h-4" /> Facturación Recurrente
                        </h3>
                        {!isEditingRecurrence ? (
                          <button 
                            onClick={() => {
                              setEditRecFreq(recurringPlan.frequency);
                              setEditRecType(recurringPlan.nextInvoice.type as 'Invoice' | 'Quote');
                              setEditRecAmount(recurringPlan.nextInvoice.total);
                              setIsEditingRecurrence(true);
                            }} 
                            className="text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100/80 p-1.5 rounded-lg transition-colors text-xs font-bold flex items-center gap-1"
                          >
                            <Edit2 className="w-3 h-3" /> Editar Plan
                          </button>
                        ) : (
                          <span className="text-xs font-bold text-emerald-600 bg-emerald-100 px-2 py-1 rounded-lg">
                            Editando
                          </span>
                        )}
                    </div>
                    
                    {isEditingRecurrence ? (
                      <div className="space-y-3.5 animate-in fade-in">
                        <div>
                          <label className="block text-[10px] font-bold text-emerald-700 uppercase mb-1">Frecuencia</label>
                          <select 
                            value={editRecFreq}
                            onChange={(e) => setEditRecFreq(e.target.value as any)}
                            className="w-full p-2 rounded-xl border border-emerald-200 bg-white outline-none text-xs text-emerald-900 font-medium"
                          >
                            <option value="WEEKLY">Semanal</option>
                            <option value="BIWEEKLY">Quincenal</option>
                            <option value="MONTHLY">Mensual</option>
                            <option value="BIMONTHLY">Bimensual</option>
                            <option value="QUARTERLY">Trimestral</option>
                            <option value="ANNUAL">Anual</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-emerald-700 uppercase mb-1">Tipo de Documento</label>
                          <select 
                            value={editRecType}
                            onChange={(e) => setEditRecType(e.target.value as any)}
                            className="w-full p-2 rounded-xl border border-emerald-200 bg-white outline-none text-xs text-emerald-900 font-medium"
                          >
                            <option value="Invoice">Factura</option>
                            <option value="Quote">Cotización</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-emerald-700 uppercase mb-1">Monto ({recurringPlan.nextInvoice.currency})</label>
                          <input 
                            type="number"
                            value={editRecAmount}
                            onChange={(e) => setEditRecAmount(parseFloat(e.target.value) || 0)}
                            className="w-full p-2 rounded-xl border border-emerald-200 bg-white outline-none text-xs text-emerald-900 font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-emerald-700 uppercase mb-1">Ciclos / Facturas Programadas</label>
                          <input 
                            type="number"
                            min="1"
                            value={editRecCycles}
                            onChange={(e) => setEditRecCycles(parseInt(e.target.value, 10) || 1)}
                            className="w-full p-2 rounded-xl border border-emerald-200 bg-white outline-none text-xs text-emerald-900 font-medium"
                          />
                        </div>
                        
                        <div className="flex justify-end gap-2 pt-1">
                          <button 
                            onClick={() => setIsEditingRecurrence(false)} 
                            disabled={isSavingRecurrence}
                            className="text-xs font-bold text-emerald-800 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors"
                          >
                            Cancelar
                          </button>
                          <button 
                            onClick={handleSaveRecurrencePlan} 
                            disabled={isSavingRecurrence}
                            className="text-xs font-bold bg-emerald-600 text-white px-3 py-1.5 rounded-lg hover:bg-emerald-700 transition-colors shadow-sm flex items-center gap-1"
                          >
                            {isSavingRecurrence ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin" /> Guardando...
                              </>
                            ) : 'Guardar'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                          <div className="flex justify-between items-center text-sm">
                              <span className="text-emerald-700/70">Frecuencia:</span>
                              <span className="font-bold text-emerald-900 capitalize">
                                  {recurringPlan.frequency === 'WEEKLY' ? 'Semanal' :
                                   recurringPlan.frequency === 'BIWEEKLY' ? 'Quincenal' :
                                   recurringPlan.frequency === 'MONTHLY' ? 'Mensual' :
                                   recurringPlan.frequency === 'BIMONTHLY' ? 'Bimensual' :
                                   recurringPlan.frequency === 'QUARTERLY' ? 'Trimestral' :
                                   recurringPlan.frequency === 'ANNUAL' ? 'Anual' : recurringPlan.frequency}
                              </span>
                          </div>
                          <div className="flex justify-between items-center text-sm">
                              <span className="text-emerald-700/70">Tipo:</span>
                              <span className="font-bold text-emerald-900">
                                  {recurringPlan.nextInvoice.type === 'Invoice' ? 'Factura' : 'Cotización'}
                              </span>
                          </div>
                          <div className="flex justify-between items-center text-sm">
                              <span className="text-emerald-700/70">Próxima Emisión:</span>
                              <span className="font-bold text-emerald-900">
                                  {(() => {
                                      const base = recurringPlan.nextInvoice.date || new Date().toISOString();
                                      const d = new Date(base);
                                      switch(recurringPlan.frequency) {
                                          case 'WEEKLY': d.setDate(d.getDate() + 7); break;
                                          case 'BIWEEKLY': d.setDate(d.getDate() + 14); break;
                                          case 'MONTHLY': d.setMonth(d.getMonth() + 1); break;
                                          case 'BIMONTHLY': d.setMonth(d.getMonth() + 2); break;
                                          case 'QUARTERLY': d.setMonth(d.getMonth() + 3); break;
                                          case 'ANNUAL': d.setFullYear(d.getFullYear() + 1); break;
                                      }
                                      return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
                                  })()}
                              </span>
                          </div>
                          <div className="flex justify-between items-center text-sm">
                              <span className="text-emerald-700/70">Monto:</span>
                              <span className="font-bold text-emerald-900">
                                  {recurringPlan.nextInvoice.currency} ${recurringPlan.nextInvoice.total.toFixed(2)}
                              </span>
                          </div>
                          <div className="flex justify-between items-center text-sm">
                              <span className="text-emerald-700/70">Ciclos Restantes:</span>
                              <span className="font-bold text-[#1c2938] bg-emerald-100/50 px-2 py-0.5 rounded-md text-xs">
                                  {recurringPlan.remainingCycles}
                              </span>
                          </div>
                      </div>
                    )}
                </div>
            )}

            {/* INTEGRATIONS CARD (New & Prominent) */}
            <div className={`p-6 rounded-[2rem] border transition-all ${clientData.stripeCustomerId ? 'bg-indigo-50/50 border-indigo-100' : 'bg-slate-50 border-slate-100'}`}>
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2 text-xs uppercase tracking-wider">
                        <CreditCard className={`w-4 h-4 ${clientData.stripeCustomerId ? 'text-indigo-500' : 'text-slate-400'}`} /> Conexión Stripe
                    </h3>
                    {clientData.stripeCustomerId && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                </div>

                {!clientData.stripeCustomerId || isEditingStripeId ? (
                    <div className="space-y-4">
                        <p className="text-[11px] text-slate-500 leading-relaxed italic">
                            Vincula este cliente con Stripe para automatizar la creación de facturas cuando recibas pagos.
                        </p>
                        
                        <button 
                            onClick={() => {
                                setIsEditingStripeId(true);
                                setShowStripeSelector(true);
                                fetchStripeCustomers();
                            }}
                            className="w-full py-3 bg-indigo-600 text-white rounded-2xl text-xs font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-indigo-200/50"
                        >
                            <Search className="w-4 h-4" /> Buscar Cliente en Stripe
                        </button>

                        <div className="flex items-center gap-2 pt-2">
                            <div className="h-px bg-slate-200 flex-1"></div>
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter">O ID Manual</span>
                            <div className="h-px bg-slate-200 flex-1"></div>
                        </div>

                        <div className="flex gap-2">
                            <input 
                                value={editForm.stripeCustomerId || ''}
                                onChange={(e) => setEditForm({...editForm, stripeCustomerId: e.target.value})}
                                className="flex-1 p-2 bg-white border border-slate-200 rounded-xl text-[10px] font-mono outline-none focus:border-indigo-400"
                                placeholder="cus_..."
                            />
                            <button 
                                onClick={() => {
                                    handleProfileSave();
                                    setIsEditingStripeId(false);
                                }}
                                className="px-3 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold hover:bg-indigo-600 hover:text-white transition-colors"
                            >
                                OK
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div>
                            <label className="text-[9px] uppercase font-bold text-indigo-400 tracking-wider block mb-1">Customer ID Asociado</label>
                            <div className="flex items-center gap-2">
                                <code className="bg-white px-2 py-1 rounded-lg border border-indigo-100 text-xs font-mono text-indigo-700 flex-1">{clientData.stripeCustomerId}</code>
                                <button 
                                    onClick={() => {
                                        setIsEditingStripeId(true);
                                        setShowStripeSelector(true);
                                        fetchStripeCustomers();
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg transition-all"
                                    title="Editar ID"
                                >
                                    <Edit2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 bg-emerald-50 p-2 rounded-xl border border-emerald-100/50">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="text-[10px] font-bold text-emerald-700 leading-none">Automatización Activa</span>
                        </div>
                    </div>
                )}
            </div>

            {/* STRIPE CUSTOMER SELECTOR MODAL */}
            {showStripeSelector && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
                        <div className="p-8 border-b border-slate-50">
                            <div className="flex justify-between items-center mb-6">
                                <div>
                                    <h3 className="text-xl font-black text-[#1c2938]">Vincular con Stripe</h3>
                                    <p className="text-sm text-slate-400">Selecciona el cliente correspondiente en Stripe</p>
                                </div>
                                <button onClick={() => setShowStripeSelector(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                                    <X className="w-6 h-6 text-slate-400" />
                                </button>
                            </div>

                            <div className="relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                    type="text" 
                                    placeholder="Buscar por nombre, email o ID (cus_...)"
                                    value={stripeSearch}
                                    onChange={(e) => setStripeSearch(e.target.value)}
                                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl text-sm outline-none focus:border-indigo-400 focus:bg-white transition-all"
                                    autoFocus
                                />
                            </div>
                        </div>

                        <div className="max-h-[400px] overflow-y-auto p-4 space-y-2 bg-slate-50/50">
                            {isLoadingStripeCustomers ? (
                                <div className="py-12 text-center space-y-3">
                                    <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mx-auto" />
                                    <p className="text-sm text-slate-500 font-medium">Consultando clientes en Stripe...</p>
                                </div>
                            ) : filteredStripeCustomers.length > 0 ? (
                                filteredStripeCustomers.map(customer => (
                                    <button 
                                        key={customer.id}
                                        onClick={() => {
                                            setEditForm({ ...editForm, stripeCustomerId: customer.id });
                                            setOptimisticOverrides(prev => ({ ...prev, stripeCustomerId: customer.id }));
                                            onUpdateClientContact(clientName, {
                                                ...dbClientData,
                                                name: clientName,
                                                email: clientData.email,
                                                address: clientData.address,
                                                taxId: clientData.taxId,
                                                phone: clientData.phone,
                                                tags: clientData.tags,
                                                notes: clientData.notes,
                                                stripeCustomerId: customer.id
                                            } as any);
                                            setShowStripeSelector(false);
                                            setIsEditingStripeId(false);
                                        }}
                                        className="w-full p-4 bg-white border border-slate-100 rounded-2xl text-left hover:border-indigo-400 hover:shadow-md transition-all group flex items-center justify-between"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className="p-2 bg-slate-50 text-slate-400 rounded-xl group-hover:bg-indigo-50 group-hover:text-indigo-500 transition-colors">
                                                <User className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-800 text-sm group-hover:text-indigo-600">{customer.name}</p>
                                                <p className="text-xs text-slate-400">{customer.email || 'No email'}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <code className="text-[10px] font-mono text-slate-300 group-hover:text-indigo-300">{customer.id}</code>
                                        </div>
                                    </button>
                                ))
                            ) : (
                                <div className="py-12 text-center">
                                    <Building className="w-10 h-10 text-slate-200 mx-auto mb-2" />
                                    <p className="text-sm text-slate-400">No encontramos clientes con ese nombre.</p>
                                </div>
                            )}
                        </div>
                        
                        <div className="p-6 bg-white border-t border-slate-50 text-center">
                            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-bold mb-1">¿No encuentras al cliente?</p>
                            <p className="text-[11px] text-slate-400">Asegúrate de que esté creado en tu Panel de Stripe.</p>
                        </div>
                    </div>
                </div>
            )}

            {/* QUICK ACTIONS CARD */}
            <div className="bg-[#27bea5]/5 p-6 rounded-[2rem] border border-[#27bea5]/20">
               <h3 className="font-bold text-[#1c2938] mb-4 text-sm uppercase tracking-wider">Acciones Rápidas</h3>
               <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => onCreateDocument && onCreateDocument('Quote', clientData as DbClient)} 
                    className="bg-white p-3 rounded-xl shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-left group"
                  >
                     <div className="p-2 bg-purple-50 text-purple-600 rounded-lg w-fit mb-2 group-hover:bg-purple-600 group-hover:text-white transition-colors"><FileBadge className="w-4 h-4" /></div>
                     <span className="text-xs font-bold text-slate-600 block">Nueva Cotización</span>
                  </button>
                  <button 
                    onClick={() => onCreateDocument && onCreateDocument('Invoice', clientData as DbClient)} 
                    className="bg-white p-3 rounded-xl shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-left group"
                  >
                     <div className="p-2 bg-blue-50 text-blue-600 rounded-lg w-fit mb-2 group-hover:bg-blue-600 group-hover:text-white transition-colors"><FileText className="w-4 h-4" /></div>
                     <span className="text-xs font-bold text-slate-600 block">Nueva Factura</span>
                  </button>
               </div>
            </div>
         </div>

         {/* RIGHT COLUMN: BITACORA & HISTORY */}
         <div className="lg:col-span-2 space-y-8">
            
            {/* BITACORA (Active Log) */}
            <div className="space-y-4">
                <div className="flex items-center justify-between items-end">
                   <h3 className="font-bold text-[#1c2938] text-lg flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-[#27bea5]" /> Bitácora Activa
                      <span className="bg-slate-100 text-slate-500 text-xs px-2 py-0.5 rounded-full">{activeDocs.length}</span>
                   </h3>
                   
                   {activeDocs.length > 0 && (
                      <div className="flex items-center gap-4">
                         <button 
                            onClick={() => {
                               if (selectedDocIds.length === activeDocs.length) {
                                  setSelectedDocIds([]);
                               } else {
                                  setSelectedDocIds(activeDocs.map(d => d.id));
                               }
                            }}
                            className="text-xs font-bold text-slate-400 hover:text-[#27bea5] transition-colors flex items-center gap-1.5"
                         >
                            <CheckCircle2 className={`w-4 h-4 ${selectedDocIds.length === activeDocs.length ? 'text-[#27bea5]' : ''}`} />
                            {selectedDocIds.length === activeDocs.length ? 'Desmarcar Todo' : 'Seleccionar Todo'}
                         </button>

                         <button 
                           onClick={() => setIsEmailModalOpen(true)}
                           disabled={selectedDocIds.length === 0}
                           className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-base font-black transition-all ${
                             selectedDocIds.length > 0 
                               ? 'bg-[#1c2938] text-white shadow-[0_10px_30px_-10px_rgba(28,41,56,0.5)] hover:bg-[#27bea5] hover:-translate-y-1 hover:shadow-[0_15px_35px_-10px_rgba(39,190,165,0.4)] animate-pulse-subtle' 
                               : 'bg-slate-100 text-slate-300 cursor-not-allowed border border-slate-200'
                           }`}
                         >
                            <Mail className={`w-5 h-5 ${selectedDocIds.length > 0 ? 'text-[#27bea5]' : ''}`} />
                            Enviar por Email {selectedDocIds.length > 0 && `(${selectedDocIds.length})`}
                         </button>
                      </div>
                   )}
                </div>

               {activeDocs.length > 0 ? (
                  <div className="space-y-3">
                     {activeDocs.map(doc => (
                        <div 
                           key={doc.id}
                           className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 hover:border-[#27bea5] hover:shadow-md transition-all cursor-pointer group flex items-center justify-between"
                        >
                           <div className="flex items-center gap-4">
                              <div 
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const isSelected = selectedDocIds.includes(doc.id);
                                    if (isSelected) {
                                        setSelectedDocIds(prev => prev.filter(id => id !== doc.id));
                                    } else {
                                        setSelectedDocIds(prev => [...prev, doc.id]);
                                    }
                                }}
                                className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${selectedDocIds.includes(doc.id) ? 'bg-[#27bea5] border-[#27bea5] shadow-sm' : 'border-slate-200 group-hover:border-[#27bea5]'}`}
                              >
                                {selectedDocIds.includes(doc.id) && <Check className="w-4 h-4 text-white" />}
                              </div>

                              <div 
                                onClick={() => onSelectInvoice(doc)}
                                className="flex items-center gap-4"
                              >
                                <div className={`p-3 rounded-xl ${doc.type === 'Quote' ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'}`}>
                                   {doc.type === 'Quote' ? <FileBadge className="w-5 h-5" /> : <Wallet className="w-5 h-5" />}
                                </div>
                                <div>
                                   <h4 className="font-bold text-[#1c2938] group-hover:text-[#27bea5] transition-colors">
                                      {doc.type === 'Quote' ? 'Cotización' : 'Factura'} #{doc.id}
                                   </h4>
                                   <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                                      <Calendar className="w-3 h-3" /> {new Date(doc.date).toLocaleDateString()}
                                   </p>
                                </div>
                              </div>
                           </div>
                           <div className="text-right" onClick={() => onSelectInvoice(doc)}>
                              <p className="font-bold text-lg text-[#1c2938]">{currencySymbol}{doc.total.toLocaleString()}</p>
                              <span className={`text-[10px] font-bold uppercase px-2 py-1 rounded-lg border ${getStatusColor(doc.status)}`}>
                                 {doc.status}
                              </span>
                           </div>
                        </div>
                     ))}
                  </div>
               ) : (
                  <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl p-8 text-center">
                     <CheckCircle2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                     <p className="text-slate-500 font-medium">Todo al día</p>
                     <p className="text-slate-400 text-sm">No hay documentos pendientes con este cliente.</p>
                  </div>
               )}
            </div>

            {/* HISTORY */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
               <h3 className="font-bold text-slate-400 text-sm uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4" /> Historial Cerrado
               </h3>
               
               <div className="bg-white rounded-3xl border border-slate-100 divide-y divide-slate-50">
                  {historyDocs.map(doc => (
                     <div 
                       key={doc.id}
                       onClick={() => onSelectInvoice(doc)}
                       className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer first:rounded-t-3xl last:rounded-b-3xl"
                     >
                        <div className="flex items-center gap-4">
                           <div className={`w-2 h-2 rounded-full ${doc.status === 'Aceptada' || doc.status === 'Pagada' ? 'bg-green-400' : 'bg-red-400'}`}></div>
                           <div>
                              <p className="font-medium text-[#1c2938] text-sm">{doc.type === 'Quote' ? 'Cotización' : 'Factura'} #{doc.id}</p>
                              <p className="text-xs text-slate-400">{new Date(doc.date).toLocaleDateString()}</p>
                           </div>
                        </div>
                        <div className="text-right">
                           <p className="font-bold text-slate-600 text-sm">{currencySymbol}{doc.total.toLocaleString()}</p>
                           {doc.status === 'Rechazada' && <span className="text-[10px] text-red-400 font-bold">Rechazada</span>}
                           {doc.status === 'Incobrable' && <span className="text-[10px] text-red-400 font-bold">Incobrable</span>}
                        </div>
                     </div>
                  ))}
                  {historyDocs.length === 0 && (
                     <div className="p-8 text-center text-slate-400 text-sm">
                        Sin historial previo.
                     </div>
                  )}
               </div>
            </div>

         </div>
      </div>

      {/* FLOATING SECTION: MULTI-SELECT ACTIONS */}
      {selectedDocIds.length > 0 && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-8">
            <div className="bg-[#1c2938] text-white px-8 py-4 rounded-[2rem] shadow-2xl border border-white/10 flex items-center gap-6 backdrop-blur-md bg-opacity-95 text-center">
                <div className="flex -space-x-2">
                    {selectedDocIds.slice(0, 3).map((id, i) => (
                        <div key={id} className={`w-10 h-10 rounded-full border-4 border-[#1c2938] flex items-center justify-center text-[11px] font-black ${i % 2 === 0 ? 'bg-[#27bea5]' : 'bg-blue-500'}`}>
                           {id.slice(-2)}
                        </div>
                    ))}
                    {selectedDocIds.length > 3 && (
                        <div className="w-10 h-10 rounded-full border-4 border-[#1c2938] bg-slate-700 flex items-center justify-center text-[11px] font-black">
                            +{selectedDocIds.length - 3}
                        </div>
                    )}
                </div>
                
                <div className="h-10 w-px bg-white/10"></div>
                
                <div className="text-left">
                    <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest leading-none mb-1">Selección</p>
                    <p className="text-sm font-black leading-none">
                        <span className="text-[#27bea5]">{selectedDocIds.length}</span> documentos
                    </p>
                </div>

                <div className="flex gap-3">
                    <button 
                        onClick={() => setSelectedDocIds([])}
                        className="px-5 py-2.5 hover:bg-white/5 rounded-2xl text-xs font-bold transition-colors border border-white/5"
                    >
                        Limpiar
                    </button>
                    <button 
                        onClick={() => setIsEmailModalOpen(true)}
                        className="bg-[#27bea5] text-white px-8 py-2.5 rounded-2xl font-black text-xs flex items-center gap-2 hover:scale-105 transition-all shadow-[0_10px_20px_-5px_rgba(39,190,165,0.4)] active:scale-95"
                    >
                        <Send className="w-4 h-4" /> Enviar por Email
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* EMAIL MODAL */}
      {isEmailModalOpen && (
        <MultiDocumentEmailModal 
          isOpen={isEmailModalOpen}
          onClose={() => setIsEmailModalOpen(false)}
          client={{
              name: clientData.name,
              email: clientData.email
          }}
          selectedInvoices={invoices.filter(i => selectedDocIds.includes(i.id))}
          issuer={issuer}
          onSuccess={() => setSelectedDocIds([])}
          onUpdateStatus={onUpdateStatus}
        />
      )}
    </div>
  );
};

export default ClientDetail;
