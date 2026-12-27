export type UserRole = 'customer' | 'restaurant' | 'admin';

export type RestaurantStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PayoutStatus = 'pending' | 'processing' | 'settled';

export type PaymentMethod = 'UPI' | 'Card' | 'COD';

export type ComplaintStatus = 'open' | 'in_review' | 'resolved';

export type ComplaintCategory =
  | 'Missing item'
  | 'Wrong order'
  | 'Cold or stale food'
  | 'Late delivery'
  | 'Packaging or quality'
  | 'Payment or refund'
  | 'Other';

export interface RestaurantSchedule {
  enabled: boolean;
  openTime: string; // "HH:mm" e.g. "11:00"
  closeTime: string; // "HH:mm" e.g. "23:00" (supports overnight shifts)
  closedDays: number[]; // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  lastAutoState?: 'open' | 'closed';
  lastAutoKey?: string;
}

export type PartnerMemberRole = 'owner' | 'manager' | 'staff';

export interface PartnerTeamMember {
  id: string;
  name: string;
  phone: string;
  email?: string;
  password: string;
  role: Exclude<PartnerMemberRole, 'owner'>;
  addedBy?: string;
  createdAt: string;
}

export interface Restaurant {
  id: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  password?: string;
  teamMembers?: PartnerTeamMember[];
  cuisine: string[];
  address: string;
  city: string;
  lat?: number;
  lng?: number;
  fssaiLicense: string;
  fssaiDocUrl?: string;
  fssaiDocName?: string;
  gstNumber?: string;
  panNumber?: string;
  panDocUrl?: string;
  panDocName?: string;
  aadhaarNumber?: string;
  aadhaarDocUrl?: string;
  aadhaarDocName?: string;
  bankAccountHolder?: string;
  bankNameVerified?: boolean;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankBranch?: string;
  upiId?: string;
  menuCategories?: string[];
  coverImage: string;
  menuDocUrl?: string;
  menuDocName?: string;
  rating: number;
  reviewCount: number;
  deliveryTimeMins: number;
  costForTwo: number;
  distanceKm: number;
  isPureVeg: boolean;
  isOpen: boolean;
  status: RestaurantStatus;
  rejectionReason?: string;
  suspensionReason?: string;
  suspendedAt?: string;
  commissionRate: number;
  offerText?: string;
  openingHours?: string;
  schedule?: RestaurantSchedule;
  createdAt: string;
}

export interface MenuAddon {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: string;
  price: number;
  imageUrl: string;
  isVeg: boolean;
  isAvailable: boolean;
  isBestseller?: boolean;
  prepTimeMins: number;
  includes: string[]; // What the customer gets inside this dish
  addons: MenuAddon[]; // Optional paid/free add-ons
}

export interface CartItem {
  cartKey: string; // unique by menuItem.id + sorted addon ids
  menuItem: MenuItem;
  restaurantId: string;
  restaurantName: string;
  quantity: number;
  selectedAddons: MenuAddon[];
  addonNote?: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number; // base + addons per unit
  basePrice: number;
  quantity: number;
  isVeg: boolean;
  selectedAddons?: MenuAddon[];
  includes?: string[];
  addonNote?: string;
  imageUrl?: string;
}

export interface RiderInfo {
  name: string;
  phone: string;
  vehicle: string;
  rating: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerEmail?: string;
  customerName: string;
  customerPhone: string;
  deviceId?: string;
  restaurantId: string;
  restaurantName: string;
  restaurantPhone?: string;
  deliveryAddress: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  packagingFee?: number;
  taxAmount: number;
  discountAmount: number;
  couponCode?: string;
  totalAmount: number;
  commissionAmount: number;
  restaurantPayout: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  rider?: RiderInfo;
  riderProgress: number;
  restaurantLat?: number;
  restaurantLng?: number;
  deliveryLat?: number;
  deliveryLng?: number;
  riderLat?: number;
  riderLng?: number;
  riderLocationUpdatedAt?: string;
  etaMinutes: number;
  prepTimeMins?: number;
  acceptedAt?: string;
  prepDeadlineAt?: string;
  readyAt?: string;
  delayAlertSent?: boolean;
  notes?: string;
  dateKey: string;
  placedAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  customerName: string;
  rating: number; // 1 to 5
  comment: string;
  restaurantReply?: string;
  createdAt: string;
}

export interface Complaint {
  id: string;
  orderId?: string;
  orderNumber?: string;
  restaurantId?: string;
  restaurantName?: string;
  customerName: string;
  customerPhone: string;
  category: ComplaintCategory;
  description: string;
  evidenceImage?: string;
  status: ComplaintStatus;
  resolutionNote?: string;
  refundAmount?: number;
  refundReason?: string;
  refundDeducted?: boolean;
  refundPayoutId?: string;
  refundedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type PartnerTicketStatus = 'open' | 'in_review' | 'resolved';

export type PartnerTicketCategory =
  | 'Suspension appeal'
  | 'Menu or photo update'
  | 'Order or rider issue'
  | 'Payout or refund query'
  | 'KYC or bank update'
  | 'Technical or login help'
  | 'Other';

export interface PartnerTicket {
  id: string;
  ticketNumber: string;
  restaurantId: string;
  restaurantName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  category: PartnerTicketCategory;
  subject: string;
  message: string;
  status: PartnerTicketStatus;
  adminReply?: string;
  createdAt: string;
  updatedAt: string;
}

export type ProfileChangeStatus = 'pending' | 'approved' | 'rejected';

export interface BankKycPatch {
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankBranch?: string;
  upiId?: string;
  fssaiLicense?: string;
  gstNumber?: string;
  panNumber?: string;
}

export interface ProfileChangeRequest {
  id: string;
  requestNumber: string;
  restaurantId: string;
  restaurantName: string;
  ownerName: string;
  ownerPhone: string;
  currentValues: BankKycPatch;
  requestedValues: BankKycPatch;
  reason: string;
  proofDocUrl?: string;
  proofDocName?: string;
  status: ProfileChangeStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutSettlement {
  id: string;
  restaurantId: string;
  restaurantName: string;
  dateKey: string;
  orderCount: number;
  grossSales: number;
  commissionDeducted: number;
  adjustmentAmount?: number; // negative = refund/missing-item deduction, positive = credit bonus
  adjustmentRemark?: string;
  adjustedAt?: string;
  netPayout: number;
  status: PayoutStatus;
  utrReference?: string;
  settledAt?: string;
}

export interface AppNotification {
  id: string;
  recipientRole: UserRole;
  restaurantId?: string;
  title: string;
  message: string;
  orderId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface SavedAddress {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  line1: string;
  area: string;
  city: string;
  pincode: string;
  lat?: number;
  lng?: number;
}

export interface Coupon {
  id: string;
  code: string;
  label: string;
  minOrder: number;
  discountType: 'flat' | 'percent';
  value: number;
  maxDiscount: number;
  isActive: boolean;
  singleUsePerUser?: boolean;
  firstOrderOnly?: boolean;
  usedByKeys?: string[]; // locked by dev:<deviceId>, ph:<phoneDigits>, em:<email>
}

export interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  addresses: SavedAddress[];
  deviceId: string;
  totalOrders: number;
  totalSpent: number;
  createdAt: string;
  lastSeenAt: string;
}

export interface InspirationItem {
  id: string;
  name: string;
  keyword: string;
  imageUrl: string;
}

export interface OfferBanner {
  id: string;
  title: string;
  subtitle: string;
  couponCode?: string;
  imageUrl?: string;
  bgColor: string;
  isActive: boolean;
}

export interface AdminCredentials {
  email: string;
  password: string;
}

export interface StoreConfig {
  brandName: string;
  tagline: string;
  footerCopyright?: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementCouponCode?: string;
  announcementBg?: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroImage: string;
  featuredRestaurantId: string;
  cuisines: string[];
  showInspiration: boolean;
  inspirationTitle: string;
  showTopBrands: boolean;
  topBrandsTitle: string;
  offerBanners: OfferBanner[];
  deliveryFee: number;
  freeDeliveryThreshold: number;
  packagingFee?: number;
  taxPercent: number;
  defaultCommissionRate: number;
  supportPhone: string;
  supportWhatsapp?: string;
  supportEmail: string;
  privacyPolicy: string;
  termsPolicy: string;
  refundPolicy: string;
}

export interface AuthSession {
  role: UserRole;
  name: string;
  email: string;
  phone?: string;
  restaurantId?: string;
  partnerRole?: PartnerMemberRole;
  partnerMemberId?: string;
}
