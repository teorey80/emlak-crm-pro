
export type ProspectStage = 'pool' | 'new' | 'follow_up' | 'meeting' | 'authorization' | 'other_agent' | 'snoozed' | 'won' | 'lost';
export type ProspectOutcome = 'reached' | 'no_answer' | 'plan' | 'do_not_contact';

// Notun kaynağı: malik dışındaki kişilerden gelen bilgi malikle görüşme sayılmaz.
export type ProspectSpokeWith = 'owner' | 'management' | 'tenant' | 'agent' | 'other';

export interface ProspectNoteInput {
  request_id: string;
  case_id: string;
  date: string; // YYYY-MM-DD
  spoke_with: ProspectSpokeWith;
  spoke_with_name: string;
  note: string;
  stage: ProspectStage;
  next_action: string;
  next_action_at: string | null;
}

// Aktivite formlarındaki daire seçimi
export interface UnitOption {
  id: string;
  site_name: string;
  block: string;
  unit: string;
  stage: ProspectStage;
  property_id?: string | null;
  contact: { id: string; name: string; phone: string; customer_id: string | null };
}
export interface UnitSelection {
  caseId: string;
  contactId: string;
  role: ProspectSpokeWith;
  linkOwner: boolean;
}

export interface ProspectEngagement {
  conversations: number;
  attempts: number;
  plans: number;
  imported: number;
  crmEvents: number;
  lastConversationAt: string | null;
}

export interface ProspectContact {
  customer_id?: string | null;
  id: string;
  name: string;
  phone: string;
  do_not_contact: boolean;
}

export interface ProspectStartInput {
  request_id: string;
  activity_id?: string;
  case_id?: string;
  expected_version?: number;
  source_kind: 'fsbo' | 'manual';
  name: string;
  phone: string;
  site_id?: string | null;
  rooms?: string | null;
  site_name: string;
  block: string;
  unit: string;
  source_url: string;
  channel: string;
  transaction_type: string;
  outcome: ProspectOutcome;
  note: string;
  stage: ProspectStage;
  next_action: string;
  next_action_at: string | null;
  closed_reason: string;
}

export interface ProspectActivitySource {
  activity: Activity;
  customer: Pick<Customer, 'id' | 'name' | 'phone'>;
  linkedCaseId?: string;
}

export interface ProspectCase {
  id: string;
  contact_id: string;
  source_kind?: 'list' | 'fsbo' | 'manual';
  contact: ProspectContact;
  site_id?: string | null;
  rooms?: string | null;
  site_name: string;
  block: string;
  unit: string;
  stage: ProspectStage;
  transaction_type: string;
  priority: string;
  source_key: string;
  source_url: string;
  source_note: string;
  source_metadata: Record<string, string>;
  data_warning: string;
  last_note: string;
  search_notes?: string;
  last_contact_at: string | null;
  next_action: string;
  next_action_at: string | null;
  closed_reason: string;
  property_id?: string | null;
  version: number;
  created_at: string;
  engagement?: ProspectEngagement;
  history?: ProspectEvent[];
}

export interface ProspectEvent {
  id: string;
  case_id: string;
  occurred_at: string | null;
  date_precision: 'day' | 'minute' | 'unknown';
  created_at: string;
  outcome: ProspectOutcome | 'import' | 'info';
  spoke_with?: ProspectSpokeWith | null;
  spoke_with_name?: string;
  note: string;
  stage: ProspectStage;
  next_action: string;
  next_action_at: string | null;
}

export interface ProspectEventInput {
  request_id: string;
  case_id: string;
  expected_version: number;
  occurred_at: string;
  outcome: ProspectOutcome;
  note: string;
  stage: ProspectStage;
  next_action: string;
  next_action_at: string | null;
  closed_reason: string;
}

export interface ProspectImportRow {
  source_key: string;
  source_url: string;
  name: string;
  phone: string;
  site_name: string;
  block: string;
  unit: string;
  stage: ProspectStage;
  do_not_contact: boolean;
  transaction_type: string;
  priority: string;
  source_note: string;
  source_metadata: Record<string, string>;
  data_warning: string;
  next_action: string;
  next_action_at: string | null;
  events: Array<Pick<ProspectEvent, 'occurred_at' | 'note' | 'stage' | 'next_action' | 'next_action_at'> & { date_precision?: ProspectEvent['date_precision'] }>;
}

export interface ProspectImportBatch {
  format: 'emlakcrm-prospecting-v1';
  source_name: string;
  rows: ProspectImportRow[];
}

export interface Property {
  id: string;
  title: string;
  price: number;
  currency: string;
  location: string;
  type: string; // Daire, Villa, Rezidans, Büro & Ofis, Arsa, etc.
  status: string; // Satılık, Kiralık, Devren Satılık, etc.
  rooms: string;
  area: number; // Net m2 for list view
  bathrooms: number;
  heating: string;
  site_id?: string | null;
  site?: string;
  images: string[];
  description: string;
  coordinates: { lat: number; lng: number };

  // Kategori Sistemi (Sahibinden uyumlu)
  category?: 'KONUT' | 'ISYERI' | 'ARSA';
  subCategory?: string; // Satılık, Kiralık, Devren, Kat Karşılığı

  // Alan Bilgileri
  grossArea?: number; // Brüt m²
  netArea?: number; // Net m²
  openArea?: number; // Açık alan m²

  // Yapı Özellikleri
  buildingAge?: number;
  currentFloor?: number; // Bulunduğu Kat
  floorCount?: number; // Toplam Kat Sayısı
  kitchenType?: string; // Açık, Kapalı, Amerikan, Ankastre
  balcony?: number; // Balkon sayısı (0-4+)
  elevator?: string; // Var, Yok
  parking?: string; // Yok, Açık, Kapalı, Açık & Kapalı

  // Durum ve Sahiplik
  furnished?: boolean; // Eşyalı mı
  usageStatus?: string; // Boş, Kiracılı, Mülk Sahibi
  dues?: number; // Aidat
  deposit?: number; // Depozito
  creditEligible?: boolean; // Krediye Uygun
  ownerType?: string; // Mülk Sahibi, Vasi, Yetkili, Vekil
  deedStatus?: string; // Kat Mülkiyetli, Hisseli, vb.
  propertyNumber?: string; // Taşınmaz Numarası
  listingSource?: string; // Kimden: Emlak Ofisinden, Sahibinden
  exchange?: string; // Takaslı: Evet, Hayır

  // Konum Bilgileri
  city?: string;
  district?: string;
  neighborhood?: string;
  address?: string;
  isInSite?: boolean; // Site içinde mi
  siteName?: string; // Site adı

  // Mülk Sahibi Bilgileri
  ownerId?: string;
  ownerName?: string;
  ownerPhone?: string;

  // Çoklu Seçim Özellikleri (arrays)
  facades?: string[]; // Cephe: Kuzey, Güney, Doğu, Batı
  interiorFeatures?: string[]; // İç Özellikler
  exteriorFeatures?: string[]; // Dış Özellikler
  neighborhoodFeatures?: string[]; // Muhit
  transportationFeatures?: string[]; // Ulaşım
  viewFeatures?: string[]; // Manzara
  residenceType?: string; // Konut Tipi: Dubleks, Tripleks, vb.
  accessibilityFeatures?: string[]; // Engelliye Uygun

  // Arsa Özel Alanları
  zoningStatus?: string; // İmar Durumu
  blockNo?: string; // Ada No
  parcelNo?: string; // Parsel No
  sheetNo?: string; // Pafta No
  kaks?: string; // KAKS (Emsal)
  gabari?: string; // Gabari
  landInfrastructure?: string[]; // Altyapı
  landLocation?: string[]; // Konum özellikleri
  landGeneralFeatures?: string[]; // Genel özellikler

  // İşyeri Özel Alanları
  tenanted?: string; // Kiracılı: Evet, Hayır, Bilinmiyor
  condition?: string; // Durumu: Sıfır, İkinci El
  workplaceFeatures?: string[]; // İşyeri özellikleri

  // Eski alanlar (geriye uyumluluk)
  imarDurumu?: string;
  adaNo?: string;
  paftaNo?: string;
  balkon?: 'Var' | 'Yok';
  asansor?: 'Var' | 'Yok';
  kimden?: string;
  krediyeUygunluk?: 'Evet' | 'Hayır';
  takas?: 'Evet' | 'Hayır';

  // Tarihler
  listingDate?: string;
  listingType?: string;

  // Publishing flags
  publishedOnMarketplace?: boolean;
  publishedOnPersonalSite?: boolean;

  // Multi-User / Office
  officeId?: string;
  office_id?: string;
  user_id?: string;
  visibility?: 'public' | 'private' | 'office_only';

  // Listing Status Management
  listingStatus?: 'Aktif' | 'Pasif' | 'Satıldı' | 'Kiralandı' | 'Kapora Alındı';
  listing_status?: string;
  created_at?: string; // DB field
  updated_at?: string; // DB field

  // Kapora (Deposit) Tracking
  depositAmount?: number;        // Kapora miktarı
  deposit_amount?: number;       // DB field
  depositDate?: string;          // Kapora tarihi
  deposit_date?: string;         // DB field
  depositBuyerId?: string;       // Kapora veren müşteri ID
  deposit_buyer_id?: string;     // DB field
  depositBuyerName?: string;     // Kapora veren müşteri adı
  deposit_buyer_name?: string;   // DB field
  depositNotes?: string;         // Kapora notları
  deposit_notes?: string;        // DB field
  inactiveReason?: string;
  inactive_reason?: string;
  soldDate?: string;
  sold_date?: string;
  rentedDate?: string;
  rented_date?: string;
  tenant_id?: string;
  tenant_name?: string;
  current_monthly_rent?: number;
  tenant_lease_end_date?: string;

  // Draft
  isDraft?: boolean;
  lastSavedAt?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: 'Aktif' | 'Potansiyel' | 'Pasif';
  customerType?: 'Alıcı' | 'Satıcı' | 'Kiracı' | 'Kiracı Adayı' | 'Mal Sahibi' | 'Emlakçı';
  source: string;
  createdAt: string;
  interactions: Interaction[]; // Kept for backward compatibility but will use global Activities
  avatar: string;

  // Extended fields
  notes?: string;
  hasPets?: boolean;
  petDetails?: string;
  currentHousingStatus?: 'Kiracı' | 'Ev Sahibi' | 'Ailesiyle';
  currentRegion?: string;

  // Professional & Extra
  occupation?: string;
  company?: string;
  birthDate?: string;
  maritalStatus?: 'Evli' | 'Bekar';
  secondPhone?: string;

  // Office
  officeId?: string;
  office_id?: string;
  user_id?: string;
}

export interface Request {
  id: string;
  customerId: string;
  customerName: string;
  type: 'Daire' | 'Villa' | 'Müstakil Ev' | 'Ofis' | 'İşyeri' | 'Arsa';
  requestType: 'Satılık' | 'Kiralık'; // NEW Field
  status: 'Aktif' | 'Pasif' | 'Sonuçlandı';
  minPrice: number;
  maxPrice: number;
  currency: string;
  city: string;
  district: string; // Can be specific district or "Tümü"
  date: string;
  notes?: string;
  minRooms?: string; // e.g. "2+1"
  siteId?: string; // Requested specific site
  siteName?: string; // For display
  created_at?: string; // DB field

  // Office
  office_id?: string;
  user_id?: string;
}

export interface Interaction {
  id: string;
  type: 'Telefon' | 'E-posta' | 'Görüşme' | 'Gösterim';
  date: string;
  note: string;
  icon: string; // icon name
}

// Yer gösteriminde gezdirilen tek bir portföy: kendi portföyümüz (propertyId)
// veya başka bir emlakçının portföyü (emlakçı + site + oda + blok/daire)
export interface ShownProperty {
  propertyId?: string | null;
  title?: string | null;
  brokerCustomerId?: string | null;
  brokerName?: string | null;
  siteId?: string | null;
  siteName?: string | null;
  rooms?: string | null;
  block?: string | null;
  unit?: string | null;
}

export interface Activity {
  id: string;
  type: 'Yer Gösterimi' | 'Gelen Arama' | 'Giden Arama' | 'Ofis Toplantısı' | 'Tapu İşlemi' | 'Kapora Alındı' | 'Kira Kontratı' | 'Diğer';
  customerId: string;
  customerName: string;
  site_id?: string | null;
  rooms?: string | null;
  transaction_type?: 'Satılık' | 'Kiralık' | null;
  sharing_status?: 'open' | 'restricted' | 'unknown' | null;
  external_listing_url?: string | null;
  shown_properties?: ShownProperty[] | null; // Yer gösteriminde gezdirilen portföyler
  propertyId?: string;
  propertyTitle?: string; // Optional, e.g. just a general meeting
  date: string;
  time?: string; // HH:mm format
  description: string;
  status: 'Olumlu' | 'Olumsuz' | 'Düşünüyor' | 'Tamamlandı' | 'Planlandı';
  unit_case_id?: string | null; // Görüşmenin ait olduğu daire (Daire Defteri)
  unit_role?: ProspectSpokeWith | null;
  prospecting_event_id?: string | null;
  prospecting_case_id?: string | null;
  prospecting_source_kind?: 'list' | 'fsbo' | 'manual' | null;
  prospecting_outcome?: 'reached' | 'no_answer' | 'do_not_contact' | null;
  prospecting_is_follow_up?: boolean | null;

  // Office
  office_id?: string;
  user_id?: string;
}

export interface Site {
  id: string;
  name: string;
  region: string;
  address: string;
  status: 'Aktif' | 'Pasif';
  createdAt: string;
}

export interface DashboardStat {
  label: string;
  value: string | number;
  change?: string; // e.g., "+5%"
  trend?: 'up' | 'down' | 'neutral';
}

export interface WebSiteConfig {
  domain: string;
  siteTitle: string;
  aboutText: string;
  primaryColor: string;
  phone: string;
  email: string;
  logoUrl?: string;
  isActive: boolean;
  layout: 'standard' | 'map' | 'grid';
}



export interface UserProfile {
  id: string; // Add ID
  name: string;
  title: string;
  avatar: string;
  email?: string;
  phone?: string;
  officeId?: string;
  role?: 'broker' | 'consultant' | 'staff';
  siteConfig?: WebSiteConfig;
  // Monthly targets
  monthlyTargets?: {
    salesTarget?: number;      // Aylık satış hedefi (adet)
    revenueTarget?: number;    // Aylık ciro hedefi (TL)
    commissionTarget?: number; // Aylık komisyon hedefi (TL)
  };
  // Subscription
  subscriptionPlan?: PlanType;
  subscription_plan?: string;
  isIndividual?: boolean;
  is_individual?: boolean;
}

export interface Office {
  id: string;
  name: string;
  domain?: string;
  ownerId: string;
  owner_id?: string; // DB field
  logoUrl?: string;
  address?: string;
  phone?: string;
  siteConfig?: WebSiteConfig;
  performanceSettings?: OfficePerformanceSettings;
  performance_settings?: any; // DB field (JSONB)
}

// Sale/Income Tracking
export interface SaleExpense {
  id: string;
  type: string;  // Reklam, Ulaşım, Tapu Masrafı, Diğer
  amount: number;
  description?: string;
}

export interface Sale {
  id: string;
  propertyId: string;
  property_id?: string; // DB field
  userId?: string;
  user_id?: string; // DB field
  consultantId?: string; // Who made the sale
  consultant_id?: string; // DB field
  consultantName?: string;
  consultant_name?: string; // DB field
  officeId?: string;
  office_id?: string; // DB field
  createdAt?: string;
  created_at?: string; // DB field

  // Transaction type: sale or rental
  transactionType: 'sale' | 'rental';
  transaction_type?: string; // DB field

  // Sale info (used for both sale and rental)
  salePrice: number; // For rental: total commission amount
  sale_price?: number; // DB field
  saleDate: string; // For rental: lease start date
  sale_date?: string; // DB field
  buyerId?: string; // For rental: tenant ID
  buyer_id?: string; // DB field
  buyerName?: string; // For rental: tenant name
  buyer_name?: string; // DB field

  // Rental specific fields
  monthlyRent?: number; // Aylık kira bedeli
  monthly_rent?: number; // DB field
  depositAmount?: number; // Depozito tutarı
  deposit_amount?: number; // DB field
  leaseDuration?: number; // Kira süresi (ay)
  lease_duration?: number; // DB field
  leaseEndDate?: string; // Kira bitiş tarihi
  lease_end_date?: string; // DB field

  // Commission - Alıcıdan Alınan
  buyerCommissionAmount: number;  // Alıcıdan alınan tutar (manuel giriş)
  buyer_commission_amount?: number; // DB field
  buyerCommissionRate: number;  // Alıcı komisyon oranı (otomatik hesaplanan)
  buyer_commission_rate?: number; // DB field

  // Commission - Satıcıdan Alınan
  sellerCommissionAmount: number;  // Satıcıdan alınan tutar (manuel giriş)
  seller_commission_amount?: number; // DB field
  sellerCommissionRate: number;  // Satıcı komisyon oranı (otomatik hesaplanan)
  seller_commission_rate?: number; // DB field

  // Commission - Toplam (hesaplanmış)
  commissionRate: number;  // Toplam oran (%)
  commission_rate?: number; // DB field
  commissionAmount: number;  // Toplam tutar
  commission_amount?: number; // DB field
  kdvIncluded?: boolean;
  kdv_included?: boolean;
  kdvRate?: number;
  kdv_rate?: number;
  kdvAmount?: number;
  kdv_amount?: number;
  netCommissionExKdv?: number;
  net_commission_ex_kdv?: number;
  grossAmountWithKdv?: number;
  gross_amount_with_kdv?: number;

  // Expenses
  expenses: SaleExpense[];
  totalExpenses: number;
  total_expenses?: number; // DB field

  // Revenue sharing
  officeShareRate: number;  // Percentage (e.g., 50)
  office_share_rate?: number; // DB field
  consultantShareRate: number;
  consultant_share_rate?: number; // DB field
  officeShareAmount: number;
  office_share_amount?: number; // DB field
  consultantShareAmount: number;
  consultant_share_amount?: number; // DB field
  netProfit: number;
  net_profit?: number; // DB field

  // Notes
  notes?: string;

  // Joined data
  propertyTitle?: string;
}

// Document Management
export interface Document {
  id: string;
  entityType: 'property' | 'customer' | 'sale';
  entityId: string;
  documentType: string;
  fileName: string;
  fileId: string; // Google Drive file ID
  mimeType: string;
  webViewLink: string;
  webContentLink?: string;
  thumbnailLink?: string;
  fileSize?: number;
  uploadedBy: string;
  uploadedByName?: string;
  createdAt: string;
  notes?: string;
  // DB fields
  entity_type?: string;
  entity_id?: string;
  document_type?: string;
  file_name?: string;
  file_id?: string;
  mime_type?: string;
  web_view_link?: string;
  web_content_link?: string;
  thumbnail_link?: string;
  file_size?: number;
  uploaded_by?: string;
  uploaded_by_name?: string;
  created_at?: string;
  office_id?: string;
}

// ==================== SUBSCRIPTION SYSTEM ====================

export type PlanType = 'free' | 'pro';
export type SubscriptionStatus = 'active' | 'cancelled' | 'expired';

export interface Subscription {
  id: string;
  userId: string;
  user_id?: string;
  officeId?: string;
  office_id?: string;
  plan: PlanType;
  status: SubscriptionStatus;
  startedAt: string;
  started_at?: string;
  expiresAt?: string;
  expires_at?: string;
  adminNotes?: string;
  admin_notes?: string;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
}

export interface PlanLimits {
  plan: PlanType;
  maxProperties: number; // -1 = sınırsız
  max_properties?: number;
  maxCustomers: number;  // -1 = sınırsız
  max_customers?: number;
  priceMonthly: number;
  price_monthly?: number;
  description?: string;
}

export interface AdminUser {
  id: string;
  userId: string;
  user_id?: string;
  role: 'admin' | 'super_admin';
  createdAt?: string;
  created_at?: string;
}

// ==================== OFFICE PERFORMANCE SETTINGS ====================

export interface OfficePerformanceSettings {
  // Danışmanların birbirinin performansını görmesi
  showTeamPerformance: boolean;
  // Danışmanların birbirinin satış rakamlarını görmesi
  showTeamSales: boolean;
  // Danışmanların birbirinin komisyonlarını görmesi
  showTeamCommissions: boolean;
  // Danışmanların birbirinin hedef ilerlemesini görmesi
  showTeamTargets: boolean;
  // Performans sıralamasını göster
  showPerformanceRanking: boolean;
}

export const DEFAULT_PERFORMANCE_SETTINGS: OfficePerformanceSettings = {
  showTeamPerformance: true,
  showTeamSales: true,
  showTeamCommissions: false,
  showTeamTargets: true,
  showPerformanceRanking: true,
};
