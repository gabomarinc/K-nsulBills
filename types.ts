
export enum AppView {
  DASHBOARD = 'DASHBOARD',
  WIZARD = 'WIZARD', // New AI Flow
  INVOICES = 'INVOICES',
  CLIENTS = 'CLIENTS', // New Clients View
  PARTNERS = 'PARTNERS', // Partners / Resellers View (Optional Module)
  CLIENT_DETAIL = 'CLIENT_DETAIL', // New View
  SETTINGS = 'SETTINGS',
  INVOICE_DETAIL = 'INVOICE_DETAIL', // New View
  REPORTS = 'REPORTS', // New Reports View
  GOALS = 'GOALS', // Dedicated Goals & Projections View
  CATALOG = 'CATALOG', // New Catalog View
  EXPENSES = 'EXPENSES', // New Expenses View
  EXPENSE_WIZARD = 'EXPENSE_WIZARD', // New Expense Creation Flow
  CLIENT_WIZARD = 'CLIENT_WIZARD', // New Client Creation Flow
  ACCOUNTANT_DASHBOARD = 'ACCOUNTANT_DASHBOARD',
  AI_TASKS = 'AI_TASKS',
  FISCAL_CALCULATORS = 'FISCAL_CALCULATORS',
  TAX_CALENDAR = 'TAX_CALENDAR',
}

export interface BreadcrumbItem {
  label: string;
  view: AppView;
  icon?: React.ReactNode;
}

export enum ProfileType {
  FREELANCE = 'Autónomo',
  COMPANY = 'Empresa (SAS/SL)',
  ACCOUNTANT = 'Contador Público / Firma',
}

// NEW: Database Client Structure
export interface DbClient {
  id?: string;
  name: string;
  taxId?: string;
  email?: string;
  phone?: string;
  address?: string;
  tags?: string; // Comma separated string
  notes?: string;
  status?: 'CLIENT' | 'PROSPECT';
  stripeCustomerId?: string; // NEW: Link to Stripe Customer
  createdAt?: string;
}

// NEW: Database Provider Structure
export interface DbProvider {
  id?: string;
  name: string;
  taxId?: string;
  email?: string;
  phone?: string;
  address?: string;
  category?: string;
  notes?: string;
}

export type GoalPeriodMode = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'MIXED';
export type GoalSidebarDisplay = 'AUTO' | 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'MIXED';

export interface BusinessGoalConfig {
  periodMode: GoalPeriodMode;
  sidebarDisplayPeriod?: GoalSidebarDisplay;
  monthlyTarget: number;
  quarterlyTarget: number;
  annualTarget: number;
  year?: number;
  focusNote?: string;
  updatedAt?: string;
}

export interface BusinessModulesConfig {
  salesChannelsEnabled: boolean;
  salesChannelsActivatedAt?: string;
}

export type BusinessLineImportance = 'CORE' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface BusinessLine {
  id: string;
  name: string;
  description?: string;
  importance?: BusinessLineImportance;
  color: string;
  monthlyGoal?: number;
  isActive?: boolean;
  createdAt?: string;
}

export type PartnerFlowType = 'INCOMING' | 'OUTGOING';
export type PartnerSchemeType = 'PERCENTAGE' | 'FIXED' | 'MIXED_ALWAYS' | 'MIXED_THRESHOLD';

export interface Partner {
  id: string;
  clientId?: string; // Optional link when a Client is also a Partner
  name: string;
  category?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  notes?: string;
  status: 'ACTIVE' | 'INACTIVE';
  color: string;
  defaultBusinessLineId?: string;
  flowType: PartnerFlowType;
  schemeType: PartnerSchemeType;
  percentageRate?: number;
  fixedAmount?: number;
  thresholdAmount?: number;
  createdAt?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  cost?: number; // Cost of the product/service
  description?: string; // Added optional description
  sku?: string; // Added optional SKU
  isRecurring?: boolean; // New: Monthly/Recurring flag
  businessLineId?: string; // Optional link to BusinessLine
}

export interface BrandingConfig {
  primaryColor: string;
  templateStyle: 'Modern' | 'Classic' | 'Minimal';
  logoUrl?: string;
}

export interface EmailConfig {
  provider: 'SYSTEM' | 'GMAIL' | 'SMTP' | 'RESEND'; // Added RESEND
  email?: string;
  // SMTP (Sending)
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  // IMAP (Receiving)
  imapHost?: string;
  imapPort?: number;
  useSSL?: boolean;
}

export interface DocumentSequences {
  invoicePrefix: string;
  invoiceNextNumber: number;
  quotePrefix: string;
  quoteNextNumber: number;
}

export interface PaymentIntegration {
  provider: 'PAGUELOFACIL' | 'YAPPY' | 'STRIPE' | 'MULTIPLE' | 'BOTH';
  enabled: boolean;
  // PagueloFacil
  cclw?: string; // Codigo de Comercio (Merchant ID)
  token?: string; // API Token / Key
  // Yappy
  yappyApiKey?: string;
  yappySecretKey?: string;
  yappySeed?: string;
  // Stripe
  stripeSecretKey?: string;
  // Fee Config
  gatewayFeeRate?: number; // e.g., 3.5
  gatewayFeeApplyAll?: boolean; // true = apply to all invoices, false = individual select
}

// New: Configuration for the Hourly Rate Calculator
export interface HourlyRateConfig {
  targetIncome: number;
  monthlyCosts: number;
  billableHours: number;
  calculatedRate: number;
}

// NEW: Advanced Fiscal Configuration for Panama
export interface FiscalConfig {
  entityType: 'NATURAL' | 'JURIDICA';
  companyForm?: 'SA' | 'SRL' | 'SAS' | 'EMI' | 'OTHER';
  specialRegime: 'NONE' | 'MICRO' | 'ZONA_FRANCA' | 'CIUDAD_SABER';
  annualRevenue: number; // Projected or Real
  declaredCapital: number; // For Aviso Operación
  hasEmployees: boolean; // For CSS
  itbmsRegistered: boolean; // Manual override
}

export type FollowUpProfile = 'PASSIVE' | 'NORMAL' | 'AGGRESSIVE' | 'OFF';

export interface UserProfile {
  id: string;
  name: string;
  legalName?: string; // New: Razón Social separate from Commercial Name
  email?: string; // Added email property for authentication and messaging
  type: ProfileType;
  taxId: string; // NIF, RFC, CUIT
  address?: string;
  country?: string;
  fiscalRegime?: string; // Legacy string, kept for backward compat

  // NEW: Structured Fiscal Profile
  fiscalConfig?: FiscalConfig;

  // NEW: Automatic Follow-up
  followUpProfile?: FollowUpProfile;

  // Branding
  branding?: BrandingConfig;

  // Finance
  bankName?: string; // New: Bank Name
  bankAccount?: string; // IBAN / CBU / CLABE
  bankAccountType?: 'Ahorro' | 'Corriente'; // New: Account Type
  defaultCurrency?: string; // New: Default currency for user
  billingCurrencies?: string[]; // New: Billing currencies accepted by user
  paymentTermsDays?: number;
  acceptsOnlinePayment?: boolean; // Legacy flag, migrating to paymentIntegration
  paymentIntegration?: PaymentIntegration; // New: PagueloFacil/Yappy Config
  hourlyRateConfig?: HourlyRateConfig; // New: Persisted calculator settings

  // Catalog
  defaultServices?: CatalogItem[];

  // Sequencing
  documentSequences?: DocumentSequences;

  // Comms
  toneOfVoice?: 'Formal' | 'Casual';
  emailTemplates?: {
    invoiceNew: string;
    invoiceOverdue: string;
  };
  emailConfig?: EmailConfig; // New: Email configuration
  whatsappNumber?: string;   // New: WhatsApp for sending
  whatsappCountryCode?: string; // New: Prefix

  // Subscription
  plan?: 'Free' | 'Emprendedor Pro' | 'Empresa Scale';
  renewalDate?: string;
  stripeCustomerId?: string; // NEW: To link with Stripe Billing Portal

  // AI & Services Configuration
  apiKeys?: {
    gemini?: string;
    openai?: string;
    konsul?: string;
  };

  avatar: string;
  isOnboardingComplete: boolean;

  // Accountant Specific
  managedUserIds?: string[];
  isAccountant?: boolean;

  // Optional SaaS Modules
  businessModules?: BusinessModulesConfig;

  // Business Goals (Annual / Quarterly / Monthly / Mixed)
  goalConfig?: BusinessGoalConfig;
}

export interface AccountantTask {
  id: string;
  userId: string;
  title: string;
  description?: string;
  dueDate: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  category?: 'FISCAL' | 'ADMIN' | 'AUDIT';
  linkedClientId?: string;
  aiSuggestion?: string;
}

export interface InvoiceItem {
  id: string;
  description: string; // Used as Item Name/Title
  details?: string;    // New: Extended description
  quantity: number;
  price: number;
  tax: number;
  catalogItemId?: string;
  businessLineId?: string;
}

export interface TimelineEvent {
  id: string;
  type: 'CREATED' | 'SENT' | 'OPENED' | 'CLICKED' | 'APPROVED' | 'PAID' | 'REMINDER' | 'EDITED' | 'STATUS_CHANGE';
  title: string;
  description?: string;
  timestamp: string;
  icon?: string; // Optional custom icon hint
}

export type InvoiceStatus =
  | 'Borrador'      // Draft
  | 'Creada'        // Created
  | 'Enviada'       // Sent
  | 'Seguimiento'   // Follow-up/Viewed
  | 'Negociacion'   // Negotiation (Quotes)
  | 'Aceptada'      // Accepted (Quotes) / Paid (Legacy Invoices)
  | 'Rechazada'     // Rejected
  | 'Pagada'        // Paid (New Invoices)
  | 'Abonada'       // Partially Paid (New Invoices)
  | 'Incobrable'    // Uncollectible (New Invoices)
  | 'PendingSync';  // Internal: Offline

export type RecurrenceFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'BIMONTHLY' | 'QUARTERLY' | 'ANNUAL';

export interface InvoiceRecurrence {
  frequency: RecurrenceFrequency;
  totalCycles: number;
  isRecurrent: boolean;
}

export interface PaymentRecord {
  id: string;
  date: string; // ISO string
  amount: number;
  method?: 'Banco' | 'Tarjeta' | 'Efectivo' | 'Otro';
  currency?: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  userId?: string; // LINK TO USER PROFILE
  clientId?: string; // NEW: Link to specific DB client
  clientName: string;
  clientTaxId?: string;
  clientEmail?: string; // Added client email for sending
  clientAddress?: string; // New field for Client Editing
  date: string;
  items: InvoiceItem[];
  total: number;
  discountRate?: number; // New: Persisted Discount Rate
  notes?: string; // NEW: Notes visible on invoice
  amountPaid?: number; // New: Track partial payments
  status: InvoiceStatus;
  currency: string;
  type: 'Invoice' | 'Quote' | 'Expense';
  dueDate?: string; // New: User-defined due date

  // Fiscal Logic (DGI Panama)
  withholdingAmount?: number; // Retención sufrida (ITBMS) por agentes retenedores
  expenseDeductibility?: 'FULL' | 'NONE' | 'PARTIAL'; // Full (Factura Fiscal), None (Voucher/Personal)
  isValidFiscalDoc?: boolean; // True = Factura Electrónica/Fiscal, False = Voucher/Recibo simple

  // Vital Signs
  timeline?: TimelineEvent[];
  successProbability?: number; // 0-100 (Only for Quotes)
  receiptUrl?: string; // New: For Expense receipts
  resendEmailId?: string; // New: Track email status via Resend

  // Payment Tracking
  stripeMapping?: string[]; // Array of Stripe Session/Payment IDs linked to this doc
  payments?: PaymentRecord[]; // New: Granular payment history

  // Recurrence
  recurrence?: InvoiceRecurrence;
  // Payment gateway fee flag
  payViaGateway?: boolean;

  // Optional Sales Channels (Business Line & Partner attribution)
  businessLineId?: string;
  businessLineName?: string;
  partnerId?: string;
  partnerName?: string;
  partnerCommissionOverride?: number;

  // Optional Goal Attribution (when a sale counts toward Business Goals)
  goalDate?: string;         // YYYY-MM-DD override for which month/quarter/year goal this sale counts toward
  excludeFromGoal?: boolean; // If true, excluded from goal progress
}

export interface ParsedInvoiceData {
  clientName: string;
  concept: string;
  amount: number;
  currency: string;
  detectedType: 'Invoice' | 'Quote' | 'Expense';
  date?: string; // New for Expenses
}

export interface ChartData {
  name: string;
  value: number;
}

// NEW: Structured AI Analysis for Reports
export interface FinancialAnalysisResult {
  healthScore: number; // 0-100
  healthStatus: 'Excelente' | 'Buena' | 'Regular' | 'Crítica'; // Updated to Spanish
  diagnosis: string;
  actionableTips: string[];
  projection: string;
}

// NEW: Specific Deep Dive Report for a single chart
export interface DeepDiveReport {
  chartTitle: string;
  executiveSummary: string;
  keyMetrics: { label: string; value: string; trend: 'up' | 'down' | 'neutral' }[];
  strategicInsight: string;
  recommendation: string;
}

// NEW: Price Analysis Structure
export interface PriceAnalysisResult {
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
  currency: string;
  reasoning: string;
}

// NEW: Deductibility Analysis for Expenses
export interface DeductibilityResult {
  isDeductible: boolean;
  likelihood: 'HIGH' | 'MEDIUM' | 'LOW';
  explanation: string;
  categorySuggestion: string;
  warning?: string;
}
