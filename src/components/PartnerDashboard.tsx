import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  BellRing,
  Bike,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  HelpCircle,
  ImagePlus,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Upload,
  UserPlus,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import partnerHeroTable from '../assets/images/partner_hero_table_1798124562851.jpg';
import partnerOnboardingThumb from '../assets/images/partner_onboarding_thumb_1798124563522.jpg';
import {
  buildSampleMenuCsv,
  createDraftId,
  extractTextLinesFromPdf,
  parseAddonsText,
  parseCsvMenuText,
  parseMenuLines,
  type ParsedMenuDraft,
} from '../lib/pdfMenuParser';
import { compressImageFile, getImageStorageLabel } from '../lib/media';
import { formatDateKey, IMAGES } from '../lib/seed';
import { playOrderChime, unlockAudio } from '../lib/sound';
import { LocationPickerMap } from './LocationPickerMap';
import {
  buildWhatsappUrl,
  calculatePrepTimeMins,
  DAY_LABELS,
  evaluateRestaurantSchedule,
  formatScheduleSummary,
  formatTime12h,
  useZhingat,
} from '../lib/store';
import {
  getPartnerCapabilities,
  PARTNER_ROLE_LABELS,
  PARTNER_ROLE_PERMISSIONS,
} from '../lib/partnerPermissions';
import type {
  BankKycPatch,
  MenuAddon,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PartnerMemberRole,
  PartnerTeamMember,
  PartnerTicketCategory,
} from '../types/zhingat';
import { FoodImage } from './FoodImage';
import { VegMark } from './VegMark';

type PartnerTab = 'orders' | 'menu' | 'reporting' | 'payouts' | 'reviews' | 'complaints' | 'profile' | 'team' | 'help';

interface PartnerDashboardProps {
  onBackToStorefront: () => void;
}

const CUISINE_OPTIONS = [
  'North Indian',
  'Biryani',
  'South Indian',
  'Pizza',
  'Burgers',
  'Chinese',
  'Momos',
  'Desserts',
  'Fast Food',
];

// Kitchen gets ONLY 2 buttons: Accept Order -> Order Ready (delivery/rider handled in Master Admin)
const NEXT_PARTNER_ACTION: Partial<Record<OrderStatus, { label: string; next: OrderStatus }>> = {
  placed: { label: 'Accept Order', next: 'confirmed' },
  confirmed: { label: 'Order Ready', next: 'ready' },
  preparing: { label: 'Order Ready', next: 'ready' },
};

function formatCountdown(remainingMs: number): string {
  const absSec = Math.max(0, Math.floor(Math.abs(remainingMs) / 1000));
  const m = Math.floor(absSec / 60);
  const s = absSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function PartnerDashboard({ onBackToStorefront }: PartnerDashboardProps) {
  const {
    restaurants,
    menuItems,
    orders,
    payouts,
    reviews,
    complaints,
    partnerTickets,
    profileChangeRequests,
    notifications,
    storeConfig,
    session,
    registerRestaurant,
    toggleRestaurantOpen,
    updateRestaurantProfile,
    resubmitRestaurantForApproval,
    addPartnerTeamMember,
    updatePartnerTeamMember,
    deletePartnerTeamMember,
    addMenuItem,
    bulkAddMenuItems,
    updateMenuItem,
    deleteMenuItem,
    toggleMenuItemAvailability,
    addMenuCategory,
    renameMenuCategory,
    deleteMenuCategory,
    updateOrderStatus,
    triggerPrepDelayAlert,
    replyToReview,
    updateComplaintStatus,
    submitPartnerTicket,
    submitProfileChangeRequest,
    markRoleNotificationsRead,
    loginPartner,
    logout,
    pushToast,
  } = useZhingat();

  // Auth mode
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'applications'>('login');
  const [loginEmail, setLoginEmail] = useState('partner@zhingat.in');
  const [loginPassword, setLoginPassword] = useState('partner123');
  const [loginError, setLoginError] = useState('');
  const [appLookupQuery, setAppLookupQuery] = useState('');
  const [showOnboardingGuide, setShowOnboardingGuide] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<PartnerTicketCategory>('Suspension appeal');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [changeForm, setChangeForm] = useState<BankKycPatch>({});
  const [changeReason, setChangeReason] = useState('');
  const [changeProofUrl, setChangeProofUrl] = useState('');
  const [changeProofName, setChangeProofName] = useState('');
  const [changeError, setChangeError] = useState('');
  const [resubmitModalOpen, setResubmitModalOpen] = useState(false);
  const [resubmitNote, setResubmitNote] = useState('');
  const [resubmitError, setResubmitError] = useState('');
  const [resubmitForm, setResubmitForm] = useState<{
    name: string;
    ownerName: string;
    ownerPhone: string;
    address: string;
    city: string;
    fssaiLicense: string;
    fssaiDocUrl: string;
    fssaiDocName: string;
    gstNumber: string;
    panNumber: string;
    panDocUrl: string;
    panDocName: string;
    menuDocUrl: string;
    menuDocName: string;
    bankAccountHolder: string;
    bankName: string;
    bankAccountNumber: string;
    bankIfsc: string;
    bankBranch: string;
    upiId: string;
  }>({
    name: '',
    ownerName: '',
    ownerPhone: '',
    address: '',
    city: '',
    fssaiLicense: '',
    fssaiDocUrl: '',
    fssaiDocName: '',
    gstNumber: '',
    panNumber: '',
    panDocUrl: '',
    panDocName: '',
    menuDocUrl: '',
    menuDocName: '',
    bankAccountHolder: '',
    bankName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankBranch: '',
    upiId: '',
  });
  const authPanelRef = useRef<HTMLDivElement>(null);

  const openAuthPanel = (mode: 'login' | 'register' | 'applications') => {
    setAuthMode(mode);
    window.setTimeout(() => {
      authPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Registration
  const [regName, setRegName] = useState('');
  const [regOwner, setRegOwner] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regCity, setRegCity] = useState('Mumbai');
  const [regLat, setRegLat] = useState<number | undefined>(undefined);
  const [regLng, setRegLng] = useState<number | undefined>(undefined);
  const [regFssai, setRegFssai] = useState('');
  const [regFssaiDoc, setRegFssaiDoc] = useState('');
  const [regFssaiDocName, setRegFssaiDocName] = useState('');
  const [regGst, setRegGst] = useState('');
  const [regPan, setRegPan] = useState('');
  const [regPanDoc, setRegPanDoc] = useState('');
  const [regPanDocName, setRegPanDocName] = useState('');
  const [regMenuDoc, setRegMenuDoc] = useState('');
  const [regMenuDocName, setRegMenuDocName] = useState('');
  const [regBankHolder, setRegBankHolder] = useState('');
  const [regBankName, setRegBankName] = useState('');
  const [regBankAcc, setRegBankAcc] = useState('');
  const [regBankIfsc, setRegBankIfsc] = useState('');
  const [regUpi, setRegUpi] = useState('');
  const [regCostForTwo, setRegCostForTwo] = useState('400');
  const [regDeliveryMins, setRegDeliveryMins] = useState('28');
  const [regPureVeg, setRegPureVeg] = useState(false);
  const [regCuisines, setRegCuisines] = useState<string[]>(['North Indian']);
  const [regCover, setRegCover] = useState(IMAGES.tandoor);
  const [regError, setRegError] = useState('');

  const normalizeName = (val: string) => val.trim().replace(/\s+/g, ' ').toLowerCase();
  const isBankNameVerified =
    regOwner.trim().length > 0 &&
    regBankHolder.trim().length > 0 &&
    normalizeName(regOwner) === normalizeName(regBankHolder);
  const isBankNameMismatch =
    regOwner.trim().length > 0 &&
    regBankHolder.trim().length > 0 &&
    !isBankNameVerified;

  const handleDocUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onUrl: (url: string) => void,
    onName: (name: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      pushToast('File too large', 'Please upload an image or PDF smaller than 6 MB.', 'alert');
      return;
    }
    const res = await compressImageFile(file, { maxWidth: 1000, maxHeight: 1000, targetMaxKb: 75 });
    onUrl(res.dataUrl);
    onName(file.name);
    setRegError('');
    if (res.format !== 'original') {
      pushToast(
        'Document compressed',
        `${file.name}: ${res.originalKb} KB → ${res.compressedKb} KB (${res.savedPercent}% saved).`,
        'success'
      );
    }
  };

  // Dashboard
  const [tab, setTab] = useState<PartnerTab>('orders');
  const currentPartnerRole: PartnerMemberRole = session?.partnerRole || 'owner';
  const caps = useMemo(() => getPartnerCapabilities(currentPartnerRole), [currentPartnerRole]);

  useEffect(() => {
    if (tab === 'reporting' && !caps.canViewReporting) setTab('orders');
    if (tab === 'payouts' && !caps.canViewPayouts) setTab('orders');
  }, [caps.canViewPayouts, caps.canViewReporting, tab]);

  // Team & Roles state (Zomato-style Owner / Manager / Staff)
  const [teamSearch, setTeamSearch] = useState('');
  const [permDrawerRole, setPermDrawerRole] = useState<PartnerMemberRole | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<PartnerTeamMember | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'manager' | 'staff'>('staff');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberError, setMemberError] = useState('');
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<PartnerTeamMember | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([]);
  const [rejectOrderTarget, setRejectOrderTarget] = useState<Order | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Reporting Tab State
  const [reportSubTab, setReportSubTab] = useState<'daily' | 'business'>('daily');
  const [reportDate, setReportDate] = useState<string>(() => formatDateKey(0));
  const [reportFromDate, setReportFromDate] = useState<string>(() => formatDateKey(6));
  const [reportToDate, setReportToDate] = useState<string>(() => formatDateKey(0));

  // Category-Based Menu Editor State
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [menuSearch, setMenuSearch] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [renamingCat, setRenamingCat] = useState<string | null>(null);
  const [renameCatDraft, setRenameCatDraft] = useState('');
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);

  // Bulk Menu Importer (PDF / CSV / Text Paste)
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkDrafts, setBulkDrafts] = useState<ParsedMenuDraft[]>([]);
  const [bulkDefaultCat, setBulkDefaultCat] = useState('Main Course');
  const [bulkDefaultImg, setBulkDefaultImg] = useState(IMAGES.biryani);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkStatusMsg, setBulkStatusMsg] = useState('');
  const [bulkError, setBulkError] = useState('');

  // Rich Dish Editor (with Includes & Add-ons)
  const [showDishForm, setShowDishForm] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishCategory, setDishCategory] = useState('Main Course');
  const [dishPrice, setDishPrice] = useState('');
  const [dishPrep, setDishPrep] = useState('15');
  const [dishVeg, setDishVeg] = useState(true);
  const [dishBest, setDishBest] = useState(false);
  const [dishImage, setDishImage] = useState(IMAGES.tandoor);
  const [dishIncludesText, setDishIncludesText] = useState('');
  const [dishAddons, setDishAddons] = useState<MenuAddon[]>([]);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('');
  const [newAddonVeg, setNewAddonVeg] = useState(true);

  // Review reply draft map
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [cmpNoteDrafts, setCmpNoteDrafts] = useState<Record<string, string>>({});

  const partnerRestaurant = useMemo(
    () =>
      session?.role === 'restaurant'
        ? restaurants.find((r) => r.id === session.restaurantId)
        : undefined,
    [restaurants, session]
  );

  // Shop profile + Bank/KYC edit fields
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileAddr, setProfileAddr] = useState('');
  const [profileLat, setProfileLat] = useState<number | undefined>(undefined);
  const [profileLng, setProfileLng] = useState<number | undefined>(undefined);
  const [profileHours, setProfileHours] = useState('');
  const [profileTime, setProfileTime] = useState('');
  const [profileCost, setProfileCost] = useState('');
  const [profileCover, setProfileCover] = useState('');
  const [profileFssai, setProfileFssai] = useState('');
  const [profileFssaiDoc, setProfileFssaiDoc] = useState('');
  const [profileFssaiDocName, setProfileFssaiDocName] = useState('');
  const [profileGst, setProfileGst] = useState('');
  const [profilePan, setProfilePan] = useState('');
  const [profilePanDoc, setProfilePanDoc] = useState('');
  const [profilePanDocName, setProfilePanDocName] = useState('');
  const [profileMenuDoc, setProfileMenuDoc] = useState('');
  const [profileMenuDocName, setProfileMenuDocName] = useState('');
  const [profileBankHolder, setProfileBankHolder] = useState('');
  const [profileBankName, setProfileBankName] = useState('');
  const [profileBankAcc, setProfileBankAcc] = useState('');
  const [profileBankIfsc, setProfileBankIfsc] = useState('');
  const [profileBankBranch, setProfileBankBranch] = useState('');
  const [profileUpi, setProfileUpi] = useState('');
  const [profilePureVeg, setProfilePureVeg] = useState(false);
  const [schedEnabled, setSchedEnabled] = useState(false);
  const [schedOpenTime, setSchedOpenTime] = useState('11:00');
  const [schedCloseTime, setSchedCloseTime] = useState('23:00');
  const [schedClosedDays, setSchedClosedDays] = useState<number[]>([]);

  useEffect(() => {
    if (partnerRestaurant) {
      setProfileName(partnerRestaurant.name);
      setProfilePhone(partnerRestaurant.ownerPhone);
      setProfileAddr(partnerRestaurant.address);
      setProfileLat(partnerRestaurant.lat);
      setProfileLng(partnerRestaurant.lng);
      setProfileHours(partnerRestaurant.openingHours || '10:00 AM – 11:00 PM');
      setProfileTime(String(partnerRestaurant.deliveryTimeMins));
      setProfileCost(String(partnerRestaurant.costForTwo));
      setProfileCover(partnerRestaurant.coverImage);
      setProfileFssai(partnerRestaurant.fssaiLicense || '');
      setProfileFssaiDoc(partnerRestaurant.fssaiDocUrl || '');
      setProfileFssaiDocName(partnerRestaurant.fssaiDocName || '');
      setProfileGst(partnerRestaurant.gstNumber || '');
      setProfilePan(partnerRestaurant.panNumber || '');
      setProfilePanDoc(partnerRestaurant.panDocUrl || '');
      setProfilePanDocName(partnerRestaurant.panDocName || '');
      setProfileMenuDoc(partnerRestaurant.menuDocUrl || '');
      setProfileMenuDocName(partnerRestaurant.menuDocName || '');
      setProfileBankHolder(partnerRestaurant.bankAccountHolder || '');
      setProfileBankName(partnerRestaurant.bankName || '');
      setProfileBankAcc(partnerRestaurant.bankAccountNumber || '');
      setProfileBankIfsc(partnerRestaurant.bankIfsc || '');
      setProfileBankBranch(partnerRestaurant.bankBranch || '');
      setProfileUpi(partnerRestaurant.upiId || '');
      setProfilePureVeg(Boolean(partnerRestaurant.isPureVeg));
      setSchedEnabled(Boolean(partnerRestaurant.schedule?.enabled));
      setSchedOpenTime(partnerRestaurant.schedule?.openTime || '11:00');
      setSchedCloseTime(partnerRestaurant.schedule?.closeTime || '23:00');
      setSchedClosedDays(Array.isArray(partnerRestaurant.schedule?.closedDays) ? partnerRestaurant.schedule.closedDays : []);
    }
  }, [partnerRestaurant]);

  const restOrders = useMemo(
    () => (partnerRestaurant ? orders.filter((o) => o.restaurantId === partnerRestaurant.id) : []),
    [orders, partnerRestaurant]
  );

  const restMenu = useMemo(
    () => (partnerRestaurant ? menuItems.filter((m) => m.restaurantId === partnerRestaurant.id) : []),
    [menuItems, partnerRestaurant]
  );

  // Merge restaurant saved categories + any categories used by its dishes
  const menuCategories = useMemo(() => {
    const saved = partnerRestaurant?.menuCategories || [];
    const fromDishes = restMenu.map((m) => m.category);
    const seen = new Set<string>();
    const list: string[] = [];
    [...saved, ...fromDishes].forEach((cat) => {
      const clean = cat.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    });
    return list;
  }, [partnerRestaurant?.menuCategories, restMenu]);

  const visibleMenuItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return restMenu.filter((m) => {
      if (selectedCategory !== 'ALL' && m.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuSearch, restMenu, selectedCategory]);

  const restReviews = useMemo(
    () => (partnerRestaurant ? reviews.filter((r) => r.restaurantId === partnerRestaurant.id) : []),
    [reviews, partnerRestaurant]
  );

  const restComplaints = useMemo(
    () => (partnerRestaurant ? complaints.filter((c) => c.restaurantId === partnerRestaurant.id) : []),
    [complaints, partnerRestaurant]
  );

  const restTickets = useMemo(
    () => (partnerRestaurant ? (partnerTickets || []).filter((t) => t.restaurantId === partnerRestaurant.id) : []),
    [partnerTickets, partnerRestaurant]
  );

  const restChangeRequests = useMemo(
    () =>
      partnerRestaurant
        ? (profileChangeRequests || []).filter((q) => q.restaurantId === partnerRestaurant.id)
        : [],
    [profileChangeRequests, partnerRestaurant]
  );
  const pendingChangeRequest = restChangeRequests.find((q) => q.status === 'pending') || null;
  const isBankKycLocked = Boolean(
    partnerRestaurant && (partnerRestaurant.status === 'approved' || partnerRestaurant.status === 'suspended')
  );

  const BANK_KYC_LABELS: Record<keyof BankKycPatch, string> = {
    bankAccountHolder: 'Account Holder Name',
    bankName: 'Bank Name',
    bankAccountNumber: 'Account Number',
    bankIfsc: 'IFSC Code',
    bankBranch: 'Branch Name',
    upiId: 'UPI ID',
    fssaiLicense: 'FSSAI License No.',
    gstNumber: 'GSTIN',
    panNumber: 'PAN Number',
  };

  const openBankChangeModal = () => {
    if (!partnerRestaurant) return;
    setChangeForm({
      bankAccountHolder: partnerRestaurant.bankAccountHolder || '',
      bankName: partnerRestaurant.bankName || '',
      bankAccountNumber: partnerRestaurant.bankAccountNumber || '',
      bankIfsc: partnerRestaurant.bankIfsc || '',
      bankBranch: partnerRestaurant.bankBranch || '',
      upiId: partnerRestaurant.upiId || '',
      fssaiLicense: partnerRestaurant.fssaiLicense || '',
      gstNumber: partnerRestaurant.gstNumber || '',
      panNumber: partnerRestaurant.panNumber || '',
    });
    setChangeReason('');
    setChangeProofUrl('');
    setChangeProofName('');
    setChangeError('');
    setChangeModalOpen(true);
  };

  const openResubmitModal = () => {
    if (!partnerRestaurant) return;
    setResubmitForm({
      name: partnerRestaurant.name || '',
      ownerName: partnerRestaurant.ownerName || '',
      ownerPhone: partnerRestaurant.ownerPhone || '',
      address: partnerRestaurant.address || '',
      city: partnerRestaurant.city || '',
      fssaiLicense: partnerRestaurant.fssaiLicense || '',
      fssaiDocUrl: partnerRestaurant.fssaiDocUrl || '',
      fssaiDocName: partnerRestaurant.fssaiDocName || '',
      gstNumber: partnerRestaurant.gstNumber || '',
      panNumber: partnerRestaurant.panNumber || '',
      panDocUrl: partnerRestaurant.panDocUrl || '',
      panDocName: partnerRestaurant.panDocName || '',
      menuDocUrl: partnerRestaurant.menuDocUrl || '',
      menuDocName: partnerRestaurant.menuDocName || '',
      bankAccountHolder: partnerRestaurant.bankAccountHolder || '',
      bankName: partnerRestaurant.bankName || '',
      bankAccountNumber: partnerRestaurant.bankAccountNumber || '',
      bankIfsc: partnerRestaurant.bankIfsc || '',
      bankBranch: partnerRestaurant.bankBranch || '',
      upiId: partnerRestaurant.upiId || '',
    });
    setResubmitNote('');
    setResubmitError('');
    setResubmitModalOpen(true);
  };

  const handleConfirmResubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerRestaurant) return;
    if (!resubmitForm.fssaiLicense.trim()) {
      setResubmitError('Please enter your FSSAI license number.');
      return;
    }
    if (!resubmitForm.fssaiDocUrl) {
      setResubmitError('Please upload your FSSAI certificate copy (image or PDF) before re-submitting.');
      return;
    }
    if (
      resubmitForm.ownerName.trim() &&
      resubmitForm.bankAccountHolder.trim() &&
      normalizeName(resubmitForm.ownerName) !== normalizeName(resubmitForm.bankAccountHolder)
    ) {
      setResubmitError('Account Holder Name must match your Name as per PAN Card.');
      return;
    }
    const cleanPan = resubmitForm.panNumber.trim().toUpperCase();
    const panBankMatched =
      Boolean(resubmitForm.ownerName.trim() && resubmitForm.bankAccountHolder.trim()) &&
      normalizeName(resubmitForm.ownerName) === normalizeName(resubmitForm.bankAccountHolder);

    resubmitRestaurantForApproval(
      partnerRestaurant.id,
      {
        name: resubmitForm.name.trim() || partnerRestaurant.name,
        ownerName: resubmitForm.ownerName.trim() || partnerRestaurant.ownerName,
        ownerPhone: resubmitForm.ownerPhone.trim() || partnerRestaurant.ownerPhone,
        address: resubmitForm.address.trim() || partnerRestaurant.address,
        city: resubmitForm.city.trim() || partnerRestaurant.city,
        fssaiLicense: resubmitForm.fssaiLicense.trim(),
        fssaiDocUrl: resubmitForm.fssaiDocUrl || undefined,
        fssaiDocName: resubmitForm.fssaiDocName || undefined,
        gstNumber: resubmitForm.gstNumber.trim().toUpperCase() || undefined,
        panNumber: cleanPan || undefined,
        panDocUrl: resubmitForm.panDocUrl || undefined,
        panDocName: resubmitForm.panDocName || undefined,
        menuDocUrl: resubmitForm.menuDocUrl || undefined,
        menuDocName: resubmitForm.menuDocName || undefined,
        bankAccountHolder: resubmitForm.bankAccountHolder.trim() || undefined,
        bankNameVerified: panBankMatched,
        bankName: resubmitForm.bankName.trim() || undefined,
        bankAccountNumber: resubmitForm.bankAccountNumber.trim() || undefined,
        bankIfsc: resubmitForm.bankIfsc.trim().toUpperCase() || undefined,
        bankBranch: resubmitForm.bankBranch.trim() || undefined,
        upiId: resubmitForm.upiId.trim() || undefined,
      },
      resubmitNote
    );
    setResubmitModalOpen(false);
  };

  const restNotifications = useMemo(
    () =>
      partnerRestaurant
        ? notifications.filter(
            (n) => n.recipientRole === 'restaurant' && n.restaurantId === partnerRestaurant.id
          )
        : [],
    [notifications, partnerRestaurant]
  );

  const unreadCount = restNotifications.filter((n) => !n.isRead).length;
  const activeOrdersCount = restOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length;
  const openComplaintsCount = restComplaints.filter((c) => c.status !== 'resolved').length;
  const openTicketsCount = restTickets.filter((t) => t.status !== 'resolved').length;
  const incomingPlacedOrders = useMemo(
    () => restOrders.filter((o) => o.status === 'placed'),
    [restOrders]
  );
  const activeAlertOrder = useMemo(
    () => incomingPlacedOrders.find((o) => !dismissedAlertIds.includes(o.id)) || null,
    [dismissedAlertIds, incomingPlacedOrders]
  );

  const getOrderItemImage = (item: OrderItem) => {
    if (item.imageUrl) return item.imageUrl;
    const found = menuItems.find((m) => m.id === item.menuItemId);
    if (found?.imageUrl) return found.imageUrl;
    return partnerRestaurant?.coverImage || IMAGES.biryani;
  };

  // Unlock browser Web Audio on first click/tap inside Partner Dashboard
  useEffect(() => {
    const handleUnlock = () => unlockAudio();
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // LOUD repeating kitchen alarm whenever there is ANY unaccepted ("placed") order
  const prevPlacedIdsRef = useRef<string>('');
  useEffect(() => {
    if (!partnerRestaurant) return;
    const idsKey = incomingPlacedOrders.map((o) => o.id).join(',');
    if (incomingPlacedOrders.length > 0 && idsKey !== prevPlacedIdsRef.current) {
      // Un-dismiss any newly arrived order IDs so the popup re-appears
      const currentSet = new Set(incomingPlacedOrders.map((o) => o.id));
      setDismissedAlertIds((prev) => prev.filter((id) => currentSet.has(id)));
    }
    prevPlacedIdsRef.current = idsKey;

    if (incomingPlacedOrders.length === 0 || !soundEnabled) return;

    playOrderChime();
    const intervalId = window.setInterval(() => {
      playOrderChime();
    }, 3200);
    return () => window.clearInterval(intervalId);
  }, [incomingPlacedOrders, partnerRestaurant, soundEnabled]);

  // Live 1-second timer tick for active accepted orders + auto delay notification
  useEffect(() => {
    if (!partnerRestaurant) return;
    const hasActiveTimer = restOrders.some(
      (o) => (o.status === 'confirmed' || o.status === 'preparing') && o.prepDeadlineAt
    );
    if (!hasActiveTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [partnerRestaurant, restOrders]);

  useEffect(() => {
    if (!partnerRestaurant) return;
    restOrders.forEach((o) => {
      if (
        (o.status === 'confirmed' || o.status === 'preparing') &&
        o.prepDeadlineAt &&
        !o.delayAlertSent &&
        nowMs >= new Date(o.prepDeadlineAt).getTime()
      ) {
        triggerPrepDelayAlert(o.id);
        if (soundEnabled) playOrderChime();
      }
    });
  }, [nowMs, partnerRestaurant, restOrders, soundEnabled, triggerPrepDelayAlert]);

  const filteredPayouts = useMemo(() => {
    if (!partnerRestaurant) return [];
    return payouts
      .filter((p) => p.restaurantId === partnerRestaurant.id)
      .filter((p) => {
        if (fromDate && p.dateKey < fromDate) return false;
        if (toDate && p.dateKey > toDate) return false;
        return true;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [fromDate, partnerRestaurant, payouts, toDate]);

  const payoutTotals = useMemo(
    () =>
      filteredPayouts.reduce(
        (acc, p) => ({
          orders: acc.orders + p.orderCount,
          gross: acc.gross + p.grossSales,
          commission: acc.commission + p.commissionDeducted,
          adjustments: acc.adjustments + (p.adjustmentAmount || 0),
          net: acc.net + p.netPayout,
        }),
        { orders: 0, gross: 0, commission: 0, adjustments: 0, net: 0 }
      ),
    [filteredPayouts]
  );

  const chartData = useMemo(
    () =>
      [...filteredPayouts]
        .reverse()
        .map((p) => ({ date: p.dateKey.slice(5), Gross: p.grossSales, Payout: p.netPayout })),
    [filteredPayouts]
  );

  // Daily Reporting Analytics (Selected Date + 7-day Trend)
  const reportDayOrders = useMemo(
    () => restOrders.filter((o) => o.dateKey === reportDate),
    [reportDate, restOrders]
  );

  const reportDayStats = useMemo(() => {
    const valid = reportDayOrders.filter((o) => o.status !== 'cancelled');
    const delivered = reportDayOrders.filter((o) => o.status === 'delivered');
    const cancelled = reportDayOrders.filter((o) => o.status === 'cancelled');
    const sales = valid.reduce((s, o) => s + o.subtotal, 0);
    const netPayout = valid.reduce((s, o) => s + o.restaurantPayout, 0);
    const aov = valid.length ? Math.round(sales / valid.length) : 0;
    const dayComplaints = restComplaints.filter((c) => c.createdAt.slice(0, 10) === reportDate);
    const poorReviews = restReviews.filter((r) => r.rating <= 3);
    const rejectedPct = reportDayOrders.length
      ? ((cancelled.length / reportDayOrders.length) * 100).toFixed(1)
      : '0.0';
    const avgRating = restReviews.length
      ? (restReviews.reduce((s, r) => s + r.rating, 0) / restReviews.length).toFixed(1)
      : (partnerRestaurant?.rating || 4.5).toFixed(1);
    return {
      totalOrders: reportDayOrders.length,
      deliveredCount: delivered.length,
      cancelledCount: cancelled.length,
      sales,
      netPayout,
      aov,
      complaintsCount: dayComplaints.length,
      poorReviewsCount: poorReviews.length,
      rejectedPct,
      avgRating,
    };
  }, [partnerRestaurant?.rating, reportDate, reportDayOrders, restComplaints, restReviews]);

  const reportingTrend = useMemo(() => {
    const days: { date: string; fullDate: string; sales: number; orders: number; aov: number; net: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const key = formatDateKey(i);
      const dayOrds = restOrders.filter((o) => o.dateKey === key && o.status !== 'cancelled');
      const dayPayout = partnerRestaurant
        ? payouts.find((p) => p.restaurantId === partnerRestaurant.id && p.dateKey === key)
        : undefined;
      const ordSales = dayOrds.reduce((s, o) => s + o.subtotal, 0);
      const sales = Math.max(ordSales, dayPayout?.grossSales || 0);
      const orderCount = Math.max(dayOrds.length, dayPayout?.orderCount || 0);
      const net = Math.max(
        dayOrds.reduce((s, o) => s + o.restaurantPayout, 0),
        dayPayout?.netPayout || 0
      );
      days.push({
        date: key.slice(5),
        fullDate: key,
        sales,
        orders: orderCount,
        aov: orderCount ? Math.round(sales / orderCount) : 0,
        net,
      });
    }
    return days;
  }, [partnerRestaurant, payouts, restOrders]);

  const businessReportRows = useMemo(() => {
    const dateSet = new Set<string>();
    restOrders.forEach((o) => dateSet.add(o.dateKey));
    if (partnerRestaurant) {
      payouts.filter((p) => p.restaurantId === partnerRestaurant.id).forEach((p) => dateSet.add(p.dateKey));
    }
    return Array.from(dateSet)
      .filter((d) => (!reportFromDate || d >= reportFromDate) && (!reportToDate || d <= reportToDate))
      .sort((a, b) => b.localeCompare(a))
      .map((dateKey) => {
        const dayOrds = restOrders.filter((o) => o.dateKey === dateKey);
        const validOrds = dayOrds.filter((o) => o.status !== 'cancelled');
        const delivered = dayOrds.filter((o) => o.status === 'delivered').length;
        const cancelled = dayOrds.filter((o) => o.status === 'cancelled').length;
        const pay = partnerRestaurant
          ? payouts.find((p) => p.restaurantId === partnerRestaurant.id && p.dateKey === dateKey)
          : undefined;
        const ordersCount = Math.max(validOrds.length, pay?.orderCount || 0);
        const gross = Math.max(validOrds.reduce((s, o) => s + o.subtotal, 0), pay?.grossSales || 0);
        const commission = Math.max(
          validOrds.reduce((s, o) => s + o.commissionAmount, 0),
          pay?.commissionDeducted || 0
        );
        const net = Math.max(validOrds.reduce((s, o) => s + o.restaurantPayout, 0), pay?.netPayout || 0);
        return {
          dateKey,
          ordersCount,
          delivered,
          cancelled,
          gross,
          commission,
          net,
          aov: ordersCount ? Math.round(gross / ordersCount) : 0,
        };
      });
  }, [partnerRestaurant, payouts, reportFromDate, reportToDate, restOrders]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = loginPartner(loginEmail, loginPassword);
    if (!res.ok) setLoginError(res.error || 'Sign in failed.');
    else setLoginError('');
  };

  const openAddMemberModal = (defaultRole: 'manager' | 'staff' = 'staff') => {
    setEditingMember(null);
    setMemberName('');
    setMemberPhone('');
    setMemberEmail('');
    setMemberRole(defaultRole === 'manager' && !caps.canAddManager ? 'staff' : defaultRole);
    setMemberPassword('');
    setMemberError('');
    setMemberModalOpen(true);
  };

  const openEditMemberModal = (member: PartnerTeamMember) => {
    setEditingMember(member);
    setMemberName(member.name);
    setMemberPhone(member.phone);
    setMemberEmail(member.email || '');
    setMemberRole(member.role);
    setMemberPassword(member.password);
    setMemberError('');
    setMemberModalOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerRestaurant) return;
    setMemberError('');
    const digits = memberPhone.replace(/\D/g, '');
    const pinToUse = memberPassword.trim() || (digits.length >= 4 ? digits.slice(-4) : '');

    if (editingMember) {
      const res = updatePartnerTeamMember(partnerRestaurant.id, editingMember.id, {
        name: memberName,
        phone: memberPhone,
        email: memberEmail,
        role: caps.canAddManager ? memberRole : editingMember.role,
        password: pinToUse,
      });
      if (!res.ok) {
        setMemberError(res.error || 'Could not update user.');
        return;
      }
    } else {
      const res = addPartnerTeamMember(partnerRestaurant.id, {
        name: memberName,
        phone: memberPhone,
        email: memberEmail,
        role: caps.canAddManager ? memberRole : 'staff',
        password: pinToUse,
        addedBy: session?.name || partnerRestaurant.ownerName,
      });
      if (!res.ok) {
        setMemberError(res.error || 'Could not add user.');
        return;
      }
    }
    setMemberModalOpen(false);
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    const fail = (msg: string) => {
      setRegError(msg);
      pushToast('Complete required details', msg, 'alert');
    };

    if (!regName.trim() || !regOwner.trim() || !regEmail.trim() || !regPhone.trim() || !regAddress.trim()) {
      fail('Please fill restaurant name, Name as per PAN Card, email, phone, and address.');
      return;
    }
    if (!regFssai.trim()) {
      fail('Please enter your FSSAI License number.');
      return;
    }
    if (!regFssaiDoc) {
      fail('Please upload your FSSAI License certificate to continue.');
      return;
    }
    const cleanPan = regPan.trim().toUpperCase();
    if (cleanPan.length < 10) {
      fail('Please enter a valid 10-character PAN Card number (e.g. ABCDE1234F).');
      return;
    }
    if (!regPanDoc) {
      fail('Please upload your PAN Card photo/PDF to continue.');
      return;
    }
    if (!regBankHolder.trim()) {
      fail('Please enter the bank account holder name.');
      return;
    }
    if (!isBankNameVerified) {
      fail('Account holder name must exactly match your Name as per PAN Card.');
      return;
    }
    if (!regBankName.trim() || !regBankAcc.trim() || !regBankIfsc.trim()) {
      fail('Please fill bank name, account number, and IFSC code.');
      return;
    }

    registerRestaurant({
      name: regName,
      ownerName: regOwner,
      ownerEmail: regEmail,
      ownerPhone: regPhone,
      password: regPass || 'partner123',
      cuisine: regCuisines,
      address: regAddress,
      city: regCity,
      lat: regLat,
      lng: regLng,
      fssaiLicense: regFssai,
      fssaiDocUrl: regFssaiDoc,
      fssaiDocName: regFssaiDocName,
      gstNumber: regGst,
      panNumber: cleanPan,
      panDocUrl: regPanDoc,
      panDocName: regPanDocName,
      bankAccountHolder: regBankHolder,
      bankNameVerified: isBankNameVerified,
      bankName: regBankName,
      bankAccountNumber: regBankAcc,
      bankIfsc: regBankIfsc,
      upiId: regUpi,
      costForTwo: Number(regCostForTwo) || 400,
      deliveryTimeMins: Number(regDeliveryMins) || 28,
      isPureVeg: regPureVeg,
      coverImage: regCover,
      menuDocUrl: regMenuDoc || undefined,
      menuDocName: regMenuDocName || undefined,
    });
  };

  const openAddDish = (prefillCategory?: string) => {
    setEditingDish(null);
    setDishName('');
    setDishDesc('');
    setDishCategory(
      prefillCategory || (selectedCategory !== 'ALL' ? selectedCategory : menuCategories[0] || 'Main Course')
    );
    setDishPrice('');
    setDishPrep('15');
    setDishVeg(true);
    setDishBest(false);
    setDishImage(partnerRestaurant?.coverImage || IMAGES.tandoor);
    setDishIncludesText('');
    setDishAddons([]);
    setNewAddonName('');
    setNewAddonPrice('');
    setShowDishForm(true);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerRestaurant || !newCatName.trim()) return;
    const clean = newCatName.trim();
    addMenuCategory(partnerRestaurant.id, clean);
    setSelectedCategory(clean);
    setNewCatName('');
    setShowAddCat(false);
  };

  const handleExportReportCsv = () => {
    const header = 'Date,Orders,Delivered,Cancelled,Gross Sales (INR),Commission (INR),Net Payout (INR),AOV (INR)\n';
    const rows = businessReportRows
      .map((r) => `${r.dateKey},${r.ordersCount},${r.delivered},${r.cancelled},${r.gross},${r.commission},${r.net},${r.aov}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zhingat-sales-report-${reportFromDate || 'all'}-to-${reportToDate || 'now'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Report exported', 'Sales report CSV downloaded.', 'success');
  };

  const openEditDish = (dish: MenuItem) => {
    setEditingDish(dish);
    setDishName(dish.name);
    setDishDesc(dish.description);
    setDishCategory(dish.category);
    setDishPrice(String(dish.price));
    setDishPrep(String(dish.prepTimeMins));
    setDishVeg(dish.isVeg);
    setDishBest(Boolean(dish.isBestseller));
    setDishImage(dish.imageUrl);
    setDishIncludesText((dish.includes || []).join('\n'));
    setDishAddons(dish.addons || []);
    setShowDishForm(true);
  };

  const handleAddAddonRow = () => {
    if (!newAddonName.trim()) return;
    setDishAddons((prev) => [
      ...prev,
      {
        id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: newAddonName.trim(),
        price: Math.max(0, Number(newAddonPrice) || 0),
        isVeg: newAddonVeg,
      },
    ]);
    setNewAddonName('');
    setNewAddonPrice('');
  };

  const handleSaveDish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerRestaurant || !dishName.trim() || !dishPrice) return;
    const includesList = dishIncludesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      restaurantId: partnerRestaurant.id,
      name: dishName.trim(),
      description: dishDesc.trim() || 'Freshly prepared to order.',
      category: dishCategory.trim() || 'Specials',
      price: Math.max(1, Number(dishPrice)),
      imageUrl: dishImage,
      isVeg: dishVeg,
      isAvailable: editingDish ? editingDish.isAvailable : true,
      isBestseller: dishBest,
      prepTimeMins: Math.max(5, Number(dishPrep) || 15),
      includes: includesList,
      addons: dishAddons,
    };

    if (editingDish) updateMenuItem(editingDish.id, payload);
    else addMenuItem(payload);
    setShowDishForm(false);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      pushToast('Image too large', 'Upload an image smaller than 6 MB.', 'default');
      return;
    }
    const res = await compressImageFile(file, { maxWidth: 800, maxHeight: 800, targetMaxKb: 40 });
    setter(res.dataUrl);
    pushToast(
      'Image auto-compressed',
      `${res.originalKb} KB → ${res.compressedKb} KB (${res.savedPercent}% saved, ${res.format.toUpperCase()}).`,
      'success'
    );
  };

  const openBulkMenuImporter = () => {
    setBulkError('');
    setBulkStatusMsg('');
    if (selectedCategory && selectedCategory !== 'ALL') {
      setBulkDefaultCat(selectedCategory);
    } else if (partnerRestaurant?.menuCategories?.[0]) {
      setBulkDefaultCat(partnerRestaurant.menuCategories[0]);
    }
    setBulkModalOpen(true);
  };

  const handleBulkPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBulkLoading(true);
    setBulkError('');
    setBulkStatusMsg(`Reading "${file.name}"...`);
    try {
      const { lines, pageCount, isScannedLikely } = await extractTextLinesFromPdf(file);
      if (isScannedLikely) {
        setBulkError(
          'This PDF looks like a scanned photo (no selectable text found). Paste items in the Quick Paste box below or upload a CSV/text-based PDF.'
        );
        setBulkStatusMsg('');
        return;
      }
      const parsed = parseMenuLines(lines, bulkDefaultCat);
      if (parsed.length === 0) {
        setBulkError(
          `Found text across ${pageCount} page(s), but could not detect Dish + Price rows. Try Quick Paste (e.g. "Chicken Biryani - 240") or add rows manually below.`
        );
        setBulkPasteText(lines.slice(0, 60).join('\n'));
        setBulkStatusMsg('');
      } else {
        setBulkDrafts((prev) => [...prev, ...parsed]);
        const uniqueCats = new Set(parsed.map((p) => p.category));
        setBulkStatusMsg(
          `Extracted ${parsed.length} items across ${uniqueCats.size} ${uniqueCats.size === 1 ? 'category' : 'categories'} from ${pageCount} page(s). Review, edit names, descriptions & add-ons below!`
        );
      }
    } catch {
      setBulkError('Could not read this PDF file. Try uploading a CSV or pasting menu items below.');
      setBulkStatusMsg('');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleBulkCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBulkError('');
    const text = await file.text();
    const parsed = parseCsvMenuText(text, bulkDefaultCat);
    if (parsed.length === 0) {
      setBulkError('No valid Name + Price rows found in this CSV. Download the sample CSV format to match columns.');
      return;
    }
    setBulkDrafts((prev) => [...prev, ...parsed]);
    setBulkStatusMsg(`Loaded ${parsed.length} items from "${file.name}". Review & edit before importing.`);
  };

  const handleBulkParseText = () => {
    setBulkError('');
    const lines = bulkPasteText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      setBulkError('Paste your menu lines first (one dish per line with price).');
      return;
    }
    const parsed = parseMenuLines(lines, bulkDefaultCat);
    if (parsed.length === 0) {
      setBulkError('Could not find items with prices. Example: "Chicken Biryani - 240" or "Paneer Tikka | 220 | Starters".');
      return;
    }
    setBulkDrafts((prev) => [...prev, ...parsed]);
    setBulkStatusMsg(`Parsed ${parsed.length} items from text. Edit details & click Import below.`);
    setBulkPasteText('');
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob(['\uFEFF' + buildSampleMenuCsv()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zhingat-menu-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const updateBulkDraft = (id: string, patch: Partial<ParsedMenuDraft>) => {
    setBulkDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const addBlankBulkDraft = () => {
    setBulkDrafts((prev) => [
      ...prev,
      {
        id: createDraftId(),
        name: '',
        category: bulkDefaultCat || 'Main Course',
        price: 150,
        isVeg: true,
        description: '',
        imageUrl: '',
        addonsText: '',
        prepTimeMins: 20,
      },
    ]);
  };

  const removeBulkDraft = (id: string) => {
    setBulkDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleBulkDraftImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, draftId: string) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await compressImageFile(file, { maxWidth: 600, maxHeight: 600, targetMaxKb: 35 });
    updateBulkDraft(draftId, { imageUrl: res.dataUrl });
  };

  const handleBulkImportCommit = () => {
    if (!partnerRestaurant) return;
    const valid = bulkDrafts.filter((d) => d.name.trim().length > 0 && Number(d.price) > 0);
    if (valid.length === 0) {
      setBulkError('Add at least one item with a valid name and price before importing.');
      return;
    }
    bulkAddMenuItems(
      partnerRestaurant.id,
      valid.map((d) => ({
        name: d.name.trim(),
        category: d.category.trim() || bulkDefaultCat || 'Main Course',
        price: Math.max(1, Math.round(Number(d.price))),
        isVeg: d.isVeg,
        description: d.description.trim() || `Freshly prepared ${d.name.trim()}.`,
        imageUrl: d.imageUrl.trim() || bulkDefaultImg || partnerRestaurant.coverImage || IMAGES.biryani,
        isAvailable: true,
        isBestseller: false,
        prepTimeMins: Math.max(5, Number(d.prepTimeMins) || 20),
        includes: [],
        addons: parseAddonsText(d.addonsText).map((a) => ({ ...a, isVeg: d.isVeg })),
      }))
    );
    setBulkDrafts([]);
    setBulkPasteText('');
    setBulkStatusMsg('');
    setBulkError('');
    setBulkModalOpen(false);
  };

  const handleExportCsv = () => {
    const header = 'Date,Orders,Gross Sales (INR),Commission (INR),Net Payout (INR),Status,UTR\n';
    const rows = filteredPayouts
      .map((p) => `${p.dateKey},${p.orderCount},${p.grossSales},${p.commissionDeducted},${p.netPayout},${p.status},${p.utrReference || ''}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zhingat-payouts-${partnerRestaurant?.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('CSV exported', 'Date-wise payout report downloaded.', 'success');
  };

  // Unauthenticated Partner Landing / Login / Registration / Application Tracker
  if (!partnerRestaurant) {
    const q = appLookupQuery.trim().toLowerCase();
    const matchedApplications = restaurants.filter((r) => {
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.ownerEmail.toLowerCase().includes(q) ||
        r.ownerPhone.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q)
      );
    });

    return (
      <div className="min-h-screen bg-[#F5F4F1] text-[#141210]">
        {/* Full-bleed Dark Slate Food Hero */}
        <section className="relative overflow-hidden bg-[#16181A] pb-28 text-white sm:pb-32">
          <img
            src={partnerHeroTable}
            alt="Restaurant kitchen ingredients and dishes"
            className="absolute inset-0 h-full w-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/70" />

          {/* Clean Top Bar over Hero */}
          <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-5">
            <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              {storeConfig.brandName}
            </span>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-black/25 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Customer app</span>
            </button>
          </header>

          {/* Centered Hero Proposition */}
          <div className="relative z-10 mx-auto max-w-3xl px-6 pb-8 pt-10 text-center sm:pt-16">
            <h1 className="text-balance font-display text-[clamp(2rem,4.5vw,3.4rem)] font-bold leading-[1.1] tracking-tight text-white">
              Partner with {storeConfig.brandName} and grow your business
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
              Receive live orders with loud kitchen alerts, manage dishes &amp; add-ons, and track daily bank payouts from one dashboard.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => openAuthPanel('register')}
                className="rounded-lg bg-[#D92B3A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#B91E2C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Register your restaurant
              </button>
              <button
                type="button"
                onClick={() => openAuthPanel('applications')}
                className="rounded-lg border border-white/75 bg-black/30 px-6 py-3 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View existing applications
              </button>
            </div>
            <p className="mt-4 text-xs text-white/75">
              Already live on {storeConfig.brandName}?{' '}
              <button
                type="button"
                onClick={() => openAuthPanel('login')}
                className="font-semibold text-white underline underline-offset-4 hover:text-white/90 cursor-pointer"
              >
                Sign in to dashboard
              </button>
            </p>
          </div>
        </section>

        {/* Floating White 10-Minute Onboarding Checklist Card */}
        <section className="relative z-20 mx-auto -mt-24 max-w-4xl px-4 sm:px-6">
          <div className="grid items-center gap-6 rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-xl sm:p-8 md:grid-cols-12">
            <div className="md:col-span-7">
              <h2 className="font-display text-xl font-bold text-[#141210] sm:text-2xl">
                Get started: It only takes 10 minutes
              </h2>
              <p className="mt-1 text-xs text-[#6B655E] sm:text-sm">
                Please keep these documents and details ready for a smooth sign-up
              </p>

              <ul className="mt-5 grid gap-x-5 gap-y-3.5 text-sm sm:grid-cols-2">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span className="font-medium text-[#141210]">PAN card</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span className="font-medium text-[#141210]">GST number, if applicable</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <div>
                    <p className="font-medium text-[#141210]">FSSAI license</p>
                    <p className="text-[11px] text-[#6B655E]">Required for live food orders</p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <div>
                    <p className="font-medium text-[#141210]">Menu &amp; profile food image</p>
                    <p className="text-[11px] text-[#6B655E]">Photos, prices &amp; add-ons</p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 sm:col-span-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <div>
                    <p className="font-medium text-[#141210]">Bank account details</p>
                    <p className="text-[11px] text-[#6B655E]">Account number, IFSC or UPI for date-wise payout settlements</p>
                  </div>
                </li>
              </ul>
            </div>

            {/* Interactive Onboarding Guide Preview Thumbnail */}
            <div className="md:col-span-5">
              <button
                type="button"
                onClick={() => setShowOnboardingGuide(true)}
                className="group relative block w-full overflow-hidden rounded-xl border border-[#E6E2DC] bg-[#141210] text-left cursor-pointer"
              >
                <img
                  src={partnerOnboardingThumb}
                  alt="How to onboard your restaurant on Zhingat"
                  className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-12 w-16 items-center justify-center rounded-xl bg-[#D92B3A] text-white shadow-lg transition-transform duration-200 group-hover:scale-110">
                    <Play className="h-5 w-5 fill-white" />
                  </span>
                </div>
                <div className="absolute bottom-3 left-3.5 right-3.5">
                  <p className="text-xs font-semibold text-white">How to onboard your restaurant</p>
                  <p className="text-[11px] text-white/80">3 quick steps to go live</p>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* Quiet 3-Step Onboarding Strip */}
        <section className="mx-auto max-w-4xl px-6 pb-4 pt-10">
          <div className="grid gap-6 border-b border-[#E6E2DC] pb-8 sm:grid-cols-3">
            <div>
              <p className="font-mono text-xs font-semibold text-[#D92B3A]">01</p>
              <h3 className="mt-1 font-display text-sm font-bold text-[#141210]">Submit shop &amp; KYC</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6B655E]">
                Add restaurant details, FSSAI license, GST, and bank info for payout settlements.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs font-semibold text-[#D92B3A]">02</p>
              <h3 className="mt-1 font-display text-sm font-bold text-[#141210]">Upload menu &amp; photos</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6B655E]">
                Create categories, add real food images, Veg/Non-Veg marks, included items, and add-ons.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs font-semibold text-[#D92B3A]">03</p>
              <h3 className="mt-1 font-display text-sm font-bold text-[#141210]">Verification &amp; go live</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6B655E]">
                After verification, your shop goes live and you receive loud real-time order alerts.
              </p>
            </div>
          </div>
        </section>

        {/* Partner Sign In / Register / Application Status Panel */}
        <main ref={authPanelRef} className="mx-auto max-w-3xl scroll-mt-6 px-4 pb-16 pt-6 sm:px-6">
          <div className="rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F1EC] p-1">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-[#141210] shadow-sm' : 'text-[#6B655E] hover:text-[#141210]'
                }`}
              >
                Partner Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  authMode === 'register' ? 'bg-white text-[#141210] shadow-sm' : 'text-[#6B655E] hover:text-[#141210]'
                }`}
              >
                Register New Restaurant
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('applications')}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  authMode === 'applications' ? 'bg-white text-[#141210] shadow-sm' : 'text-[#6B655E] hover:text-[#141210]'
                }`}
              >
                Existing Applications
              </button>
            </div>

            {authMode === 'login' && (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold">Restaurant Partner Console</h2>
                  <p className="mt-1 text-sm text-[#6B655E]">
                    Manage live orders, upload menu dishes with add-ons, respond to reviews, and track payouts.
                  </p>
                </div>
                {loginError && (
                  <p className="rounded-lg bg-[#D92B3A]/10 px-3 py-2 text-xs font-medium text-[#D92B3A]">
                    {loginError}
                  </p>
                )}
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B655E]">
                      Mobile Number or Email (Owner / Manager / Staff)
                    </label>
                    <input
                      type="text"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="e.g. 9820012345 or owner@restaurant.in"
                      className="w-full rounded-lg border border-[#E6E2DC] px-3.5 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#6B655E]">
                      Password / Login PIN
                    </label>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Password or PIN (last 4 digits by default)"
                      className="w-full rounded-lg border border-[#E6E2DC] px-3.5 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#D92B3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B91E2C] cursor-pointer"
                >
                  Open Partner Dashboard
                </button>
                <p className="border-t border-[#F0ECE6] pt-4 text-xs text-[#6B655E]">
                  Demo Owner: <span className="font-mono">partner@zhingat.in</span> / <span className="font-mono">partner123</span>
                  <br />
                  Managers &amp; Staff added under <strong>Team &amp; Roles</strong> can sign in directly with their mobile number.
                </p>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={handleRegister} className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold">Register your restaurant</h2>
                  <p className="mt-1 text-xs text-[#6B655E]">
                    Once submitted, your shop status stays &quot;Waiting for Approval&quot; until our team verifies your details.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B655E]">Restaurant name *</label>
                    <input type="text" required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="e.g. Royal Kitchen" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#141210]">Name as per PAN Card *</label>
                    <input type="text" required value={regOwner} onChange={(e) => { setRegOwner(e.target.value); setRegError(''); }} placeholder="Exact name on PAN card" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B655E]">Business email *</label>
                    <input type="email" required value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="owner@restaurant.in" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B655E]">Public contact phone (+91) *</label>
                    <input type="tel" required value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="+91 98200 12345" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B655E]">Create password *</label>
                    <input type="password" required value={regPass} onChange={(e) => setRegPass(e.target.value)} placeholder="Minimum 6 characters" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B655E]">City *</label>
                    <input type="text" required value={regCity} onChange={(e) => setRegCity(e.target.value)} placeholder="Mumbai" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#6B655E]">Full address *</label>
                    <input type="text" required value={regAddress} onChange={(e) => setRegAddress(e.target.value)} placeholder="Shop no., street, landmark, area" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div className="sm:col-span-2">
                    <LocationPickerMap
                      lat={regLat}
                      lng={regLng}
                      onChange={(coords, detected) => {
                        setRegLat(coords.lat);
                        setRegLng(coords.lng);
                        if (detected) {
                          if (!regAddress.trim() && detected.line1) {
                            setRegAddress([detected.line1, detected.area].filter(Boolean).join(', '));
                          }
                          if ((!regCity.trim() || regCity === 'Mumbai') && detected.city) {
                            setRegCity(detected.city);
                          }
                        }
                      }}
                      title="Pickup GPS Pin (Required for Riders)"
                      subtitle="Tap 'Use Current GPS' while standing at your shop, or drag the pin to your pickup doorway."
                      pinColor="red"
                      heightClass="h-56"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B655E]">GSTIN (optional)</label>
                    <input type="text" value={regGst} onChange={(e) => setRegGst(e.target.value.toUpperCase())} placeholder="27ABCDE1234F1Z5" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm font-mono uppercase focus:border-[#D92B3A] focus:outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-[#6B655E]">Cost for two (₹)</label>
                      <input type="number" value={regCostForTwo} onChange={(e) => setRegCostForTwo(e.target.value)} placeholder="400" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#6B655E]">Delivery mins</label>
                      <input type="number" value={regDeliveryMins} onChange={(e) => setRegDeliveryMins(e.target.value)} placeholder="28" className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm focus:border-[#D92B3A] focus:outline-none" />
                    </div>
                  </div>
                </div>

                {/* Mandatory KYC Documents (FSSAI + PAN + Uploads) */}
                <div className="space-y-3 rounded-xl border border-[#D92B3A]/25 bg-[#FEF2F2]/40 p-4">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#141210]">
                      <FileText className="h-4 w-4 text-[#D92B3A]" />
                      KYC Documents (Mandatory Uploads)
                    </p>
                    <span className="text-[10px] font-semibold text-[#D92B3A]">FSSAI &amp; PAN required</span>
                  </div>

                  {/* 1. FSSAI License + Upload */}
                  <div className="grid gap-2.5 rounded-lg border border-[#E6E2DC] bg-white p-3 sm:grid-cols-2 sm:items-end">
                    <div>
                      <label className="text-[11px] font-semibold text-[#141210]">FSSAI License No. *</label>
                      <input
                        type="text"
                        required
                        value={regFssai}
                        onChange={(e) => { setRegFssai(e.target.value); setRegError(''); }}
                        placeholder="14-digit FSSAI number"
                        className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs font-mono focus:border-[#D92B3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className={`flex w-full items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${regFssaiDoc ? 'border-[#15803D] bg-[#15803D]/5 text-[#15803D]' : 'border-[#D92B3A]/50 bg-[#FEF2F2] text-[#D92B3A] hover:bg-[#FEE2E2]'}`}>
                        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                          {regFssaiDoc ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Upload className="h-3.5 w-3.5 shrink-0" />}
                          <span className="truncate">{regFssaiDoc ? regFssaiDocName : 'Upload FSSAI Certificate *'}</span>
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => handleDocUpload(e, setRegFssaiDoc, setRegFssaiDocName)}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 2. PAN Card Number + Upload */}
                  <div className="grid gap-2.5 rounded-lg border border-[#E6E2DC] bg-white p-3 sm:grid-cols-2 sm:items-end">
                    <div>
                      <label className="text-[11px] font-semibold text-[#141210]">PAN Card Number *</label>
                      <input
                        type="text"
                        required
                        maxLength={10}
                        value={regPan}
                        onChange={(e) => { setRegPan(e.target.value.toUpperCase()); setRegError(''); }}
                        placeholder="ABCDE1234F"
                        className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs font-mono uppercase focus:border-[#D92B3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className={`flex w-full items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${regPanDoc ? 'border-[#15803D] bg-[#15803D]/5 text-[#15803D]' : 'border-[#D92B3A]/50 bg-[#FEF2F2] text-[#D92B3A] hover:bg-[#FEE2E2]'}`}>
                        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                          {regPanDoc ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Upload className="h-3.5 w-3.5 shrink-0" />}
                          <span className="truncate">{regPanDoc ? regPanDocName : 'Upload PAN Card *'}</span>
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => handleDocUpload(e, setRegPanDoc, setRegPanDocName)}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Bank & Payout Details with PAN Name Auto-Verify */}
                <div className="space-y-3 rounded-xl border border-[#E6E2DC] bg-[#F8F7F4] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#141210]">Bank &amp; Payout Details (Auto-Verified with PAN Name)</p>
                    {isBankNameVerified && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#15803D]/10 px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                        <ShieldCheck className="h-3 w-3" /> Name Verified
                      </span>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-[#141210]">Account holder name *</label>
                        {regOwner.trim() && !isBankNameVerified && (
                          <button
                            type="button"
                            onClick={() => { setRegBankHolder(regOwner.trim()); setRegError(''); }}
                            className="text-[11px] font-semibold text-[#D92B3A] hover:underline cursor-pointer"
                          >
                            Use PAN name
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        value={regBankHolder}
                        onChange={(e) => { setRegBankHolder(e.target.value); setRegError(''); }}
                        placeholder="Must match Name as per PAN Card"
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-xs focus:outline-none ${
                          isBankNameVerified
                            ? 'border-[#15803D]'
                            : isBankNameMismatch
                            ? 'border-[#D92B3A]'
                            : 'border-[#E6E2DC]'
                        }`}
                      />
                      {isBankNameVerified && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Auto-verified: matches Name as per PAN Card ({regOwner.trim()})
                        </p>
                      )}
                      {isBankNameMismatch && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#D92B3A]">
                          <XCircle className="h-3.5 w-3.5" /> Mismatch: must match &quot;{regOwner.trim()}&quot; from Name as per PAN Card
                        </p>
                      )}
                      {!isBankNameVerified && !isBankNameMismatch && (
                        <p className="mt-1 text-[11px] text-[#6B655E]">
                          Automatically checked against your &quot;Name as per PAN Card&quot; above.
                        </p>
                      )}
                    </div>
                    <input type="text" required value={regBankName} onChange={(e) => setRegBankName(e.target.value)} placeholder="Bank name (e.g. HDFC Bank) *" className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs" />
                    <input type="text" required value={regBankAcc} onChange={(e) => setRegBankAcc(e.target.value)} placeholder="Bank account number *" className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-mono" />
                    <input type="text" required value={regBankIfsc} onChange={(e) => setRegBankIfsc(e.target.value.toUpperCase())} placeholder="IFSC code *" className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-mono uppercase" />
                    <input type="text" value={regUpi} onChange={(e) => setRegUpi(e.target.value)} placeholder="UPI ID (optional)" className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-mono" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {CUISINE_OPTIONS.map((c) => {
                    const active = regCuisines.includes(c);
                    return (
                      <button
                        type="button"
                        key={c}
                        onClick={() => setRegCuisines((prev) => (active ? prev.filter((x) => x !== c) : [...prev, c]))}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                          active ? 'border-[#141210] bg-[#141210] text-white' : 'border-[#E6E2DC] text-[#6B655E]'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#141210]">Kitchen Food Type *</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setRegPureVeg(true)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                        regPureVeg
                          ? 'border-[#15803D] bg-[#15803D]/10 text-[#15803D]'
                          : 'border-[#E6E2DC] bg-white text-[#6B655E]'
                      }`}
                    >
                      <VegMark isVeg={true} /> Pure Veg Restaurant
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegPureVeg(false)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                        !regPureVeg
                          ? 'border-[#B91C1C] bg-[#B91C1C]/10 text-[#B91C1C]'
                          : 'border-[#E6E2DC] bg-white text-[#6B655E]'
                      }`}
                    >
                      <VegMark isVeg={false} /> Veg &amp; Non-Veg Kitchen
                    </button>
                  </div>
                </div>
                {/* Shop Photo / Cover Image Upload */}
                <div className="space-y-2 rounded-xl border border-[#E6E2DC] bg-[#F8F7F4] p-3.5">
                  <p className="text-xs font-bold text-[#141210]">Shop Photo / Cover Image</p>
                  <div className="flex flex-wrap items-center gap-4">
                    <FoodImage src={regCover} alt="Shop photo preview" className="h-16 w-24 shrink-0 rounded-lg object-cover border border-[#E6E2DC]" />
                    <div className="min-w-[180px] flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Upload Shop Image</span>
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setRegCover)} />
                        </label>
                        <span className="text-[10px] font-mono text-[#6B655E]">
                          {getImageStorageLabel(regCover)}
                        </span>
                      </div>
                      <input
                        type="url"
                        value={regCover.startsWith('data:') ? '' : regCover}
                        onChange={(e) => e.target.value && setRegCover(e.target.value.trim())}
                        placeholder="Or paste direct shop image URL..."
                        className="block w-full rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px]"
                      />
                    </div>
                  </div>
                </div>

                {/* Menu Card PDF / Photo Upload */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E2DC] bg-[#F8F7F4] p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#141210]">Menu Card Upload (PDF or Photo, Optional)</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#6B655E]">
                      {regMenuDoc ? `Uploaded: ${regMenuDocName || 'menu-card'}` : 'Upload your restaurant menu card for verification. You can also bulk import dishes from PDF after login.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${regMenuDoc ? 'border-[#15803D] bg-[#15803D]/10 text-[#15803D]' : 'border-[#141210] bg-white text-[#141210] hover:bg-[#FAF9F7]'}`}>
                      {regMenuDoc ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                      <span>{regMenuDoc ? 'Replace Menu' : 'Upload Menu PDF/Img'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => handleDocUpload(e, setRegMenuDoc, setRegMenuDocName)}
                      />
                    </label>
                    {regMenuDoc && (
                      <button
                        type="button"
                        onClick={() => { setRegMenuDoc(''); setRegMenuDocName(''); }}
                        className="rounded-lg p-1.5 text-[#6B655E] hover:bg-white hover:text-[#D92B3A] cursor-pointer"
                        title="Remove menu file"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {regError && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#D92B3A]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#D92B3A]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}
                <button type="submit" className="w-full rounded-lg bg-[#D92B3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B91E2C] cursor-pointer">
                  Submit for Approval
                </button>
              </form>
            )}

            {authMode === 'applications' && (
              <div className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold">Existing restaurant applications</h2>
                  <p className="mt-1 text-sm text-[#6B655E]">
                    Check whether your submitted restaurant is pending approval, live, or needs updates.
                  </p>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#847D73]" />
                  <input
                    type="text"
                    value={appLookupQuery}
                    onChange={(e) => setAppLookupQuery(e.target.value)}
                    placeholder="Search by restaurant name, email, phone, or city..."
                    className="w-full rounded-lg border border-[#E6E2DC] bg-[#F8F7F4] py-2.5 pl-10 pr-4 text-sm focus:border-[#D92B3A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="divide-y divide-[#F0ECE6] rounded-xl border border-[#E6E2DC]">
                  {matchedApplications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-[#6B655E]">
                      No matching restaurant applications found.
                    </p>
                  ) : (
                    matchedApplications.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <FoodImage src={r.coverImage} alt={r.name} className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#141210]">{r.name}</p>
                            <p className="truncate text-xs text-[#6B655E]">
                              {r.ownerName} · {r.city} · {r.ownerEmail}
                            </p>
                            {r.status === 'suspended' && r.suspensionReason && (
                              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                                Reason: {r.suspensionReason}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-semibold ${
                              r.status === 'approved'
                                ? 'text-[#15803D]'
                                : r.status === 'pending'
                                ? 'text-[#B45309]'
                                : 'text-[#D92B3A]'
                            }`}
                          >
                            {r.status === 'approved'
                              ? 'Approved & Live'
                              : r.status === 'pending'
                              ? 'Pending Review'
                              : r.status === 'suspended'
                              ? 'Suspended'
                              : 'Rejected'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setLoginEmail(r.ownerEmail);
                              setAuthMode('login');
                            }}
                            className="rounded-lg border border-[#E6E2DC] px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#F8F7F4] whitespace-nowrap cursor-pointer"
                          >
                            Sign in
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Interactive Onboarding Guide Modal */}
        {showOnboardingGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white shadow-2xl">
              <div className="relative">
                <img
                  src={partnerOnboardingThumb}
                  alt="Partner onboarding overview"
                  className="h-44 w-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <button
                  type="button"
                  onClick={() => setShowOnboardingGuide(false)}
                  aria-label="Close guide"
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
                <div className="absolute bottom-3 left-5 right-5 text-white">
                  <p className="font-display text-lg font-bold">How to onboard on {storeConfig.brandName}</p>
                  <p className="text-xs text-white/80">Everything you need to start accepting orders</p>
                </div>
              </div>
              <div className="space-y-4 p-6 text-sm">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D92B3A]/10 font-mono text-xs font-bold text-[#D92B3A]">1</span>
                  <div>
                    <p className="font-semibold text-[#141210]">Fill shop, FSSAI &amp; bank details</p>
                    <p className="text-xs text-[#6B655E]">Keep your PAN, FSSAI license, GST (if applicable), and bank account/IFSC ready.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D92B3A]/10 font-mono text-xs font-bold text-[#D92B3A]">2</span>
                  <div>
                    <p className="font-semibold text-[#141210]">Add categories, food photos &amp; add-ons</p>
                    <p className="text-xs text-[#6B655E]">Upload dish photos, mark Veg/Non-Veg, list included items, and add optional extras.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D92B3A]/10 font-mono text-xs font-bold text-[#D92B3A]">3</span>
                  <div>
                    <p className="font-semibold text-[#141210]">Get approved &amp; receive loud order alerts</p>
                    <p className="text-xs text-[#6B655E]">Once approved, your restaurant appears live on the app with date-wise payouts &amp; reports.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowOnboardingGuide(false);
                    openAuthPanel('register');
                  }}
                  className="mt-2 w-full rounded-lg bg-[#D92B3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B91E2C] cursor-pointer"
                >
                  Start registration now
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Zomato Partner-style Left Sidebar Navigation (Strictly role-scoped & NO Offers / Hyperpure / Ads!)
  const allNavItems: {
    id: PartnerTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    visible: boolean;
  }[] = [
    { id: 'orders', label: 'Orders', icon: ClipboardList, badge: activeOrdersCount, visible: true },
    { id: 'menu', label: 'Menu', icon: UtensilsCrossed, visible: true },
    { id: 'reporting', label: 'Reporting', icon: BarChart3, visible: caps.canViewReporting },
    { id: 'payouts', label: 'Sales & Payouts', icon: Wallet, visible: caps.canViewPayouts },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare, badge: restReviews.length, visible: true },
    { id: 'complaints', label: 'Complaints', icon: AlertTriangle, badge: openComplaintsCount, visible: true },
    { id: 'profile', label: 'Shop Profile', icon: Store, visible: true },
    {
      id: 'team',
      label: 'Team & Roles',
      icon: Users,
      badge: (partnerRestaurant.teamMembers?.length || 0) + 1,
      visible: true,
    },
    { id: 'help', label: 'Help & Support', icon: LifeBuoy, badge: openTicketsCount, visible: true },
  ];
  const navItems = allNavItems.filter((item) => item.visible);

  const roleBadgeClass =
    currentPartnerRole === 'owner'
      ? 'bg-[#141210] text-white'
      : currentPartnerRole === 'manager'
      ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]'
      : 'bg-[#15803D]/10 text-[#15803D]';

  return (
    <div className="flex min-h-screen bg-[#F5F4F1] text-[#141210]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[#E6E2DC] bg-white lg:flex">
        <div className="border-b border-[#E6E2DC] px-5 py-4">
          <p className="font-display text-lg font-bold text-[#D92B3A]">{storeConfig.brandName} Partner</p>
          <p className="mt-1 truncate text-xs font-semibold text-[#141210]">{partnerRestaurant.name}</p>
          <p className="truncate text-[11px] text-[#6B655E]">{partnerRestaurant.city}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${roleBadgeClass}`}>
              {PARTNER_ROLE_LABELS[currentPartnerRole]}
            </span>
            <span className="truncate text-[11px] text-[#6B655E]">{session?.name || partnerRestaurant.ownerName}</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D92B3A]/10 text-[#D92B3A]'
                    : 'text-[#6B655E] hover:bg-[#F8F7F4] hover:text-[#141210]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </span>
                {typeof badge === 'number' && badge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-[#D92B3A] text-white' : 'bg-[#F0ECE6] text-[#141210]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E6E2DC] p-3 space-y-2">
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#6B655E] hover:bg-[#F8F7F4] hover:text-[#141210] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E6E2DC] bg-white px-6 py-3.5">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold capitalize">
              {tab === 'payouts'
                ? 'Sales & Payouts'
                : tab === 'profile'
                ? 'Shop Profile & Bank Details'
                : tab === 'team'
                ? 'Team & Roles'
                : tab === 'reporting'
                ? 'Reporting'
                : tab === 'help'
                ? 'Help & Support'
                : tab}
            </h1>
            <p className="truncate text-xs text-[#6B655E] lg:hidden">
              {partnerRestaurant.name} · {PARTNER_ROLE_LABELS[currentPartnerRole]}
            </p>
          </div>

          <div className="relative flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) {
                  playOrderChime();
                  pushToast('Order ringtone ON', 'Loud kitchen bell enabled for new orders.', 'success');
                } else {
                  pushToast('Order ringtone muted', 'Unmute anytime so you never miss an order.', 'default');
                }
              }}
              title={soundEnabled ? 'Mute order ringtone' : 'Unmute order ringtone'}
              aria-label={soundEnabled ? 'Mute order ringtone' : 'Unmute order ringtone'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                soundEnabled
                  ? 'border-[#15803D]/40 bg-[#F0FDF4] text-[#15803D]'
                  : 'border-[#E6E2DC] bg-[#F8F7F4] text-[#6B655E]'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Ring ON' : 'Muted'}</span>
            </button>

            {partnerRestaurant.status === 'approved' ? (
              <button
                onClick={() => toggleRestaurantOpen(partnerRestaurant.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  partnerRestaurant.isOpen
                    ? 'bg-[#15803D] text-white'
                    : 'border border-[#E6E2DC] bg-[#F8F7F4] text-[#6B655E]'
                }`}
              >
                {partnerRestaurant.isOpen ? 'Online' : 'Offline'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309]">
                <Clock className="h-3.5 w-3.5" />
                {partnerRestaurant.status.toUpperCase()}
              </span>
            )}

            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                markRoleNotificationsRead('restaurant', partnerRestaurant.id);
              }}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E2DC] hover:bg-[#F8F7F4] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D92B3A] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={logout}
              className="rounded-lg border border-[#E6E2DC] p-2 text-[#6B655E] lg:hidden cursor-pointer"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-[#E6E2DC] bg-white p-3 shadow-xl">
                <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-2">
                  <span className="text-xs font-semibold">Alerts</span>
                  <button onClick={() => setNotifOpen(false)} className="cursor-pointer">
                    <X className="h-3.5 w-3.5 text-[#6B655E]" />
                  </button>
                </div>
                <div className="mt-2 max-h-60 space-y-2 overflow-y-auto">
                  {restNotifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#6B655E]">No notifications yet.</p>
                  ) : (
                    restNotifications.slice(0, 8).map((n) => (
                      <div key={n.id} className="rounded-lg bg-[#F8F7F4] p-2.5">
                        <p className="text-xs font-semibold">{n.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#6B655E]">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <div className="flex gap-4 overflow-x-auto border-b border-[#E6E2DC] bg-white px-4 py-2 text-xs font-medium text-[#6B655E] lg:hidden">
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`whitespace-nowrap pb-1 cursor-pointer ${
                tab === n.id ? 'border-b-2 border-[#D92B3A] text-[#141210]' : ''
              }`}
            >
              {n.label}
            </button>
          ))}
        </div>

        <main className="mx-auto w-full max-w-6xl space-y-6 p-6">
          {partnerRestaurant.status === 'suspended' ? (
            <div className="rounded-2xl border-2 border-[#D92B3A]/40 bg-[#FEF2F2] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3 max-w-2xl">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D92B3A] text-white">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-bold text-[#991B1B]">
                      Your Restaurant ID is Suspended
                    </h2>
                    <p className="text-xs text-[#7F1D1D]">
                      Your shop is currently hidden from customers and new orders are paused. You can still view past orders, payouts, complaints, and update your profile below.
                    </p>
                    <div className="rounded-xl border border-[#D92B3A]/25 bg-white px-4 py-3 text-sm text-[#141210]">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#D92B3A]">
                        Reason from {storeConfig.brandName} Support
                      </p>
                      <p className="mt-1 font-medium leading-relaxed">
                        {partnerRestaurant.suspensionReason ||
                          'Your account is currently suspended pending review. Please raise a help ticket or contact support below to get the exact details.'}
                      </p>
                      {partnerRestaurant.suspendedAt && (
                        <p className="mt-1.5 text-[11px] text-[#6B655E]">
                          Suspended on: {new Date(partnerRestaurant.suspendedAt).toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#D92B3A]/15 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setTicketCategory('Suspension appeal');
                    setTicketSubject(`Reactivation Appeal — ${partnerRestaurant.name}`);
                    setTicketMessage(
                      partnerRestaurant.suspensionReason
                        ? `Regarding suspension reason: "${partnerRestaurant.suspensionReason}". We have resolved this issue and request reactivation.`
                        : 'Please review our restaurant account and help reactivate our ID.'
                    );
                    setTab('help');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91E2C] cursor-pointer"
                >
                  <LifeBuoy className="h-3.5 w-3.5" />
                  Appeal / Request Reactivation
                </button>
                <a
                  href={`tel:${storeConfig.supportPhone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D92B3A]/35 bg-white px-3.5 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call Support ({storeConfig.supportPhone})
                </a>
                <a
                  href={buildWhatsappUrl(
                    storeConfig.supportWhatsapp || storeConfig.supportPhone,
                    `Hello ${storeConfig.brandName} Support, my restaurant "${partnerRestaurant.name}" is suspended. Reason shown: "${partnerRestaurant.suspensionReason || 'Pending review'}". Please help me reactivate my ID.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Support
                </a>
                <a
                  href={`mailto:${storeConfig.supportEmail}?subject=${encodeURIComponent(`Suspension Help - ${partnerRestaurant.name}`)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F8F7F4]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email Support
                </a>
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F8F7F4] cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Check KYC / Profile
                </button>
              </div>
            </div>
          ) : partnerRestaurant.status === 'rejected' ? (
            <div className="rounded-2xl border-2 border-[#D92B3A]/40 bg-[#FEF2F2] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3 max-w-2xl">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D92B3A] text-white">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-bold text-[#991B1B]">
                      Application Rejected — Fix &amp; Re-submit
                    </h2>
                    <p className="text-xs text-[#7F1D1D]">
                      Please update the requested document or details below and re-submit your shop for verification.
                    </p>
                    <div className="rounded-xl border border-[#D92B3A]/25 bg-white px-4 py-3 text-sm text-[#141210]">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#D92B3A]">
                        Reason for Rejection
                      </p>
                      <p className="mt-1 font-medium leading-relaxed">
                        {partnerRestaurant.rejectionReason ||
                          'Some uploaded details or documents need correction. Please check and re-upload.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#D92B3A]/15 pt-4">
                <button
                  type="button"
                  onClick={openResubmitModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91E2C] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Fix &amp; Re-submit for Approval
                </button>
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D92B3A]/35 bg-white px-3.5 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Edit Profile &amp; Upload Docs
                </button>
                <a
                  href={buildWhatsappUrl(
                    storeConfig.supportWhatsapp || storeConfig.supportPhone,
                    `Hello ${storeConfig.brandName} Support, my restaurant "${partnerRestaurant.name}" application was rejected. Reason: "${partnerRestaurant.rejectionReason || 'Needs update'}". Please help.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Support
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setTicketCategory('KYC or bank update');
                    setTab('help');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F8F7F4] cursor-pointer"
                >
                  <LifeBuoy className="h-3.5 w-3.5" />
                  Need Help?
                </button>
              </div>
            </div>
          ) : partnerRestaurant.status !== 'approved' && (
            <div className="rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                  <div>
                    <h2 className="font-display text-base font-semibold">
                      Waiting for Approval
                    </h2>
                    <p className="mt-1 text-xs text-[#6B655E]">
                      Your restaurant registration has been received and is waiting for approval. Once verified, your shop will go live automatically.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTicketCategory('KYC or bank update');
                    setTab('help');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D97706]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
                >
                  <LifeBuoy className="h-3.5 w-3.5" /> Need Help?
                </button>
              </div>
            </div>
          )}

          {/* Persistent Pulsing New Order Alert Banner (when unaccepted orders exist) */}
          {incomingPlacedOrders.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#D92B3A] bg-[#FEF2F2] px-5 py-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D92B3A] text-white animate-pulse">
                  <BellRing className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-base font-bold text-[#991B1B]">
                    {incomingPlacedOrders.length} New Incoming{' '}
                    {incomingPlacedOrders.length === 1 ? 'Order' : 'Orders'} Waiting!
                  </p>
                  <p className="text-xs text-[#7F1D1D]">
                    {soundEnabled
                      ? 'Loud alert ringtone is playing until accepted or rejected.'
                      : 'Ringtone is muted — tap Ring ON in header to hear alerts.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTab('orders');
                    setDismissedAlertIds([]);
                    if (soundEnabled) playOrderChime();
                  }}
                  className="rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91E2C] cursor-pointer"
                >
                  View &amp; Accept Order
                </button>
              </div>
            </div>
          )}

          {/* ORDERS TAB */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#6B655E] tabular-nums">{restOrders.length} total orders</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      setSoundEnabled(true);
                      playOrderChime();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#FAF9F7] cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#D92B3A]" />
                    Test loud ringtone
                  </button>
                </div>
              </div>
              {restOrders.length === 0 ? (
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-12 text-center text-sm text-[#6B655E]">
                  No orders yet. Incoming orders will pop up with a loud ringtone and food photos.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {restOrders.map((ord) => {
                    const nextAction = NEXT_PARTNER_ACTION[ord.status];
                    const isNew = ord.status === 'placed';
                    const isKitchenActive = ord.status === 'confirmed' || ord.status === 'preparing';
                    const prepMins = ord.prepTimeMins || calculatePrepTimeMins(ord.items, ord.subtotal);
                    const deadlineMs = ord.prepDeadlineAt ? new Date(ord.prepDeadlineAt).getTime() : null;
                    const remainingMs = deadlineMs !== null ? deadlineMs - nowMs : null;
                    const isDelayed = isKitchenActive && remainingMs !== null && remainingMs <= 0;
                    const totalPrepMs = prepMins * 60 * 1000;
                    const elapsedPct =
                      remainingMs !== null
                        ? Math.min(100, Math.max(0, ((totalPrepMs - remainingMs) / totalPrepMs) * 100))
                        : 0;
                    return (
                      <div
                        key={ord.id}
                        className={`overflow-hidden rounded-2xl border bg-white ${
                          isNew || isDelayed ? 'border-2 border-[#D92B3A] shadow-md' : 'border-[#E6E2DC]'
                        }`}
                      >
                        {isNew && (
                          <div className="flex items-center justify-between bg-[#D92B3A] px-5 py-2 text-xs font-bold text-white">
                            <span className="inline-flex items-center gap-1.5">
                              <BellRing className="h-3.5 w-3.5 animate-pulse" />
                              NEW ORDER — PREP TIME {prepMins} MIN
                            </span>
                            <span className="font-mono">{ord.orderNumber}</span>
                          </div>
                        )}

                        {isDelayed && (
                          <div className="flex items-center justify-between bg-[#B91C1C] px-5 py-2 text-xs font-bold text-white">
                            <span className="inline-flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
                              DELIVERY DELAYED — MARK ORDER READY NOW
                            </span>
                            <span className="font-mono">+{formatCountdown(remainingMs || 0)}</span>
                          </div>
                        )}

                        <div className="p-5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs text-[#6B655E] tabular-nums">
                                {ord.orderNumber} · {ord.dateKey} ·{' '}
                                <span className="font-semibold text-[#141210]">{ord.paymentMethod}</span>
                              </p>
                              <h3 className="mt-0.5 font-display text-lg font-bold text-[#141210]">
                                {ord.customerName}
                              </h3>
                              <a
                                href={`tel:${ord.customerPhone.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1 text-xs font-mono text-[#D92B3A] hover:underline"
                              >
                                <Phone className="h-3 w-3" />
                                {ord.customerPhone}
                              </a>
                            </div>
                            <span
                              className={`text-xs font-semibold capitalize ${
                                ord.status === 'delivered' || ord.status === 'ready'
                                  ? 'text-[#15803D]'
                                  : ord.status === 'cancelled'
                                  ? 'text-[#6B655E]'
                                  : 'text-[#D92B3A]'
                              }`}
                            >
                              {ord.status === 'ready'
                                ? 'Order Ready'
                                : ord.status.replace(/_/g, ' ')}
                            </span>
                          </div>

                          {/* Live Preparation Countdown Timer */}
                          {isKitchenActive && remainingMs !== null && !isDelayed && (
                            <div className="mt-3 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3">
                              <div className="flex items-center justify-between text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#141210]">
                                  <Clock className={`h-3.5 w-3.5 ${remainingMs < 180000 ? 'text-[#D92B3A]' : 'text-[#15803D]'}`} />
                                  Preparation timer ({prepMins} min)
                                </span>
                                <span
                                  className={`font-mono text-sm font-bold tabular-nums ${
                                    remainingMs < 180000
                                      ? 'text-[#D92B3A]'
                                      : remainingMs < 300000
                                      ? 'text-[#B45309]'
                                      : 'text-[#15803D]'
                                  }`}
                                >
                                  {formatCountdown(remainingMs)} left
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E6E2DC]">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    remainingMs < 180000
                                      ? 'bg-[#D92B3A]'
                                      : remainingMs < 300000
                                      ? 'bg-[#F59E0B]'
                                      : 'bg-[#15803D]'
                                  }`}
                                  style={{ width: `${elapsedPct}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Rider Status Strip (Assigned by Master Admin / Rapido) */}
                          {ord.status !== 'cancelled' && ord.status !== 'delivered' && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8F7F4] px-3 py-2 text-xs">
                              {ord.rider ? (
                                <>
                                  <span className="inline-flex items-center gap-1.5 text-[#141210]">
                                    <Bike className="h-3.5 w-3.5 text-[#15803D]" />
                                    <span>
                                      <strong>{ord.rider.name}</strong> · {ord.rider.vehicle}
                                    </span>
                                  </span>
                                  <a
                                    href={`tel:${ord.rider.phone.replace(/\s+/g, '')}`}
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-[#D92B3A] hover:underline"
                                  >
                                    <Phone className="h-3 w-3" />
                                    {ord.rider.phone}
                                  </a>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#B45309]">
                                  <Bike className="h-3.5 w-3.5" />
                                  Assigning rider soon
                                </span>
                              )}
                            </div>
                          )}

                          <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-[#F8F7F4] px-3 py-2 text-[11px] text-[#6B655E]">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D92B3A]" />
                            <span>{ord.deliveryAddress}</span>
                          </p>

                          {/* Ordered Food Items WITH Food Images */}
                          <div className="mt-3 space-y-2.5 border-t border-[#F0ECE6] pt-3">
                            {ord.items.map((item, idx) => (
                              <div key={`${item.menuItemId}-${idx}`} className="flex items-start gap-3">
                                <FoodImage
                                  src={getOrderItemImage(item)}
                                  alt={item.name}
                                  className="h-14 w-14 shrink-0 rounded-xl border border-[#E6E2DC] object-cover"
                                />
                                <div className="min-w-0 flex-1 text-xs">
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="flex items-center gap-1.5 font-semibold text-[#141210]">
                                      <VegMark isVeg={item.isVeg} />
                                      <span className="tabular-nums">{item.quantity}x</span>
                                      <span className="truncate">{item.name}</span>
                                    </span>
                                    <span className="font-mono font-bold tabular-nums shrink-0">
                                      ₹{item.price * item.quantity}
                                    </span>
                                  </div>
                                  {item.selectedAddons && item.selectedAddons.length > 0 && (
                                    <p className="mt-0.5 text-[11px] text-[#6B655E]">
                                      Add-ons: {item.selectedAddons.map((a) => `${a.name} (+₹${a.price})`).join(', ')}
                                    </p>
                                  )}
                                  {item.addonNote && (
                                    <p className="mt-0.5 text-[11px] font-medium text-[#B45309]">
                                      Note: {item.addonNote}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          {ord.notes && (
                            <p className="mt-3 rounded-lg bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                              Customer instruction: <strong>{ord.notes}</strong>
                            </p>
                          )}

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0ECE6] pt-3">
                            <span className="text-xs tabular-nums">
                              Bill <strong className="font-mono">₹{ord.totalAmount}</strong> · Net{' '}
                              <strong className="font-mono text-[#15803D]">₹{ord.restaurantPayout}</strong>
                            </span>
                            <div className="flex items-center gap-2">
                              {isNew && (
                                <button
                                  type="button"
                                  onClick={() => setRejectOrderTarget(ord)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D92B3A]/40 bg-white px-3.5 py-2 text-xs font-bold text-[#D92B3A] hover:bg-[#FEF2F2] cursor-pointer"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              )}
                              {nextAction ? (
                                <button
                                  type="button"
                                  onClick={() => updateOrderStatus(ord.id, nextAction.next)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white cursor-pointer ${
                                    isNew
                                      ? 'bg-[#15803D] hover:bg-[#166534]'
                                      : 'bg-[#15803D] hover:bg-[#166534]'
                                  }`}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {nextAction.label}
                                </button>
                              ) : ord.status === 'ready' ? (
                                <span className="text-xs font-semibold text-[#15803D]">
                                  Ready for pickup
                                </span>
                              ) : ord.status === 'picked_up' || ord.status === 'out_for_delivery' ? (
                                <span className="text-xs font-semibold text-[#2563EB]">
                                  With rider
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MENU TAB — Zomato-style Two-Pane Category + Item Editor */}
          {tab === 'menu' && (
            <div className="space-y-5">
              {/* Staff View-Only Notice */}
              {!caps.canEditFullMenu && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]">
                  <span className="font-semibold">
                    Staff Mode: You can mark items <strong>In Stock / Sold Out</strong> only.
                  </span>
                  <span className="text-[11px]">Contact Owner or Manager to add, edit, or delete dishes.</span>
                </div>
              )}

              {/* Top Bar: Search + Add Category + Add Item */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E2DC] bg-white p-4">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B655E]" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Search dishes or categories..."
                    className="w-full rounded-lg border border-[#E6E2DC] bg-[#F8F7F4] py-2 pl-9 pr-3 text-sm focus:border-[#D92B3A] focus:bg-white focus:outline-none"
                  />
                </div>
                {caps.canEditFullMenu && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openBulkMenuImporter}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#15803D]/40 bg-[#F0FDF4] px-3.5 py-2 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      <span>Bulk Import (PDF / CSV)</span>
                    </button>
                    <button
                      onClick={() => setShowAddCat(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F8F7F4] cursor-pointer"
                    >
                      <FolderPlus className="h-4 w-4 text-[#D92B3A]" />
                      <span>+ Add Category</span>
                    </button>
                    <button
                      onClick={() => openAddDish()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91E2C] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add New Item</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Dish Form Modal/Card (with clear labels above EVERY input) */}
              {caps.canEditFullMenu && showDishForm && (
                <form onSubmit={handleSaveDish} className="space-y-5 rounded-2xl border-2 border-[#D92B3A]/20 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
                    <div>
                      <h2 className="font-display text-lg font-bold">
                        {editingDish ? 'Edit food item' : 'Add new food item'}
                      </h2>
                      <p className="text-xs text-[#6B655E]">
                        Choose a category, add photo, list what&apos;s included, and set optional add-ons.
                      </p>
                    </div>
                    <button type="button" onClick={() => setShowDishForm(false)} className="rounded-lg p-1 hover:bg-[#F8F7F4] cursor-pointer">
                      <X className="h-5 w-5 text-[#6B655E]" />
                    </button>
                  </div>

                  {/* Prominent Veg / Non-Veg Food Type Selector */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#141210]">Food Type (Veg / Non-Veg) *</label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setDishVeg(true)}
                        className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer ${
                          dishVeg
                            ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                            : 'border-[#E6E2DC] bg-white text-[#6B655E] hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <VegMark isVeg={true} />
                        <span>Veg (Vegetarian)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDishVeg(false)}
                        className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer ${
                          !dishVeg
                            ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                            : 'border-[#E6E2DC] bg-white text-[#6B655E] hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <VegMark isVeg={false} />
                        <span>Non-Veg (Non-Vegetarian)</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#141210]">Dish Name *</label>
                      <input
                        type="text"
                        required
                        value={dishName}
                        onChange={(e) => setDishName(e.target.value)}
                        placeholder="e.g. Hyderabadi Dum Biryani"
                        className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#141210]">Category *</label>
                      <input
                        type="text"
                        required
                        list="partner-category-options"
                        value={dishCategory}
                        onChange={(e) => setDishCategory(e.target.value)}
                        placeholder="Select or type category"
                        className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm"
                      />
                      <datalist id="partner-category-options">
                        {menuCategories.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#141210]">Base Price (₹) *</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={dishPrice}
                        onChange={(e) => setDishPrice(e.target.value)}
                        placeholder="e.g. 269"
                        className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#141210]">Prep Time (mins)</label>
                      <input
                        type="number"
                        min={5}
                        value={dishPrep}
                        onChange={(e) => setDishPrep(e.target.value)}
                        placeholder="e.g. 16"
                        className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#141210]">Description (shown to customers)</label>
                      <textarea
                        value={dishDesc}
                        onChange={(e) => setDishDesc(e.target.value)}
                        placeholder="Describe taste, portion size, spices..."
                        rows={2}
                        className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  {/* What's Included in This Meal */}
                  <div className="space-y-2 rounded-xl bg-[#F8F7F4] p-4">
                    <label className="block text-xs font-semibold text-[#141210]">
                      What&apos;s included in this food (one item per line)
                    </label>
                    <textarea
                      rows={3}
                      value={dishIncludesText}
                      onChange={(e) => setDishIncludesText(e.target.value)}
                      placeholder={'1 Handi (550g) Chicken Biryani\nBurhani Raita (100ml)\nMirchi ka Salan\nSpoon & Tissue'}
                      className="w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  {/* Add-ons Builder */}
                  <div className="space-y-3 rounded-xl bg-[#F8F7F4] p-4">
                    <p className="text-xs font-semibold text-[#141210]">Add-ons (optional extras customers can select)</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newAddonName}
                        onChange={(e) => setNewAddonName(e.target.value)}
                        placeholder="Add-on name (e.g. Extra Cheese)"
                        className="flex-1 min-w-[160px] rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={newAddonPrice}
                        onChange={(e) => setNewAddonPrice(e.target.value)}
                        placeholder="Price ₹"
                        className="w-24 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-mono"
                      />
                      <div className="inline-flex overflow-hidden rounded-lg border border-[#E6E2DC] bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setNewAddonVeg(true)}
                          className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                            newAddonVeg ? 'bg-[#15803D]/15 text-[#15803D]' : 'text-[#6B655E]'
                          }`}
                        >
                          <VegMark isVeg={true} /> Veg
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewAddonVeg(false)}
                          className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                            !newAddonVeg ? 'bg-[#B91C1C]/15 text-[#B91C1C]' : 'text-[#6B655E]'
                          }`}
                        >
                          <VegMark isVeg={false} /> Non-Veg
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddAddonRow}
                        className="rounded-lg bg-[#141210] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                    {dishAddons.length > 0 && (
                      <div className="space-y-1.5">
                        {dishAddons.map((ad) => (
                          <div key={ad.id} className="flex items-center justify-between rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs">
                            <span className="flex items-center gap-2">
                              <VegMark isVeg={ad.isVeg} />
                              <span>{ad.name}</span>
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-semibold">₹{ad.price}</span>
                              <button
                                type="button"
                                onClick={() => setDishAddons((prev) => prev.filter((x) => x.id !== ad.id))}
                                className="text-[#D92B3A] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <label className="inline-flex items-center gap-2 text-xs font-medium">
                      <input type="checkbox" checked={dishBest} onChange={(e) => setDishBest(e.target.checked)} />
                      Mark as Bestseller
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E6E2DC] bg-[#F8F7F4] p-4">
                    <FoodImage src={dishImage} alt="Preview" className="h-20 w-24 rounded-lg object-cover" />
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Upload food photo (Auto-KB)</span>
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setDishImage)} />
                        </label>
                        <span className="text-[11px] font-mono text-[#6B655E]">
                          {getImageStorageLabel(dishImage)}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={dishImage.startsWith('data:') ? '' : dishImage}
                        onChange={(e) => e.target.value && setDishImage(e.target.value.trim())}
                        placeholder="Recommended: paste direct image URL (0 KB in DB)..."
                        className="block w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowDishForm(false)} className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs cursor-pointer">
                      Cancel
                    </button>
                    <button type="submit" className="rounded-lg bg-[#D92B3A] px-5 py-2 text-xs font-semibold text-white cursor-pointer">
                      {editingDish ? 'Save changes' : 'Save dish'}
                    </button>
                  </div>
                </form>
              )}

              {/* Two-Pane Zomato-Style Category Editor */}
              <div className="grid gap-5 lg:grid-cols-12">
                {/* LEFT PANE: Categories */}
                <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white lg:col-span-4">
                  <div className="flex items-center justify-between border-b border-[#E6E2DC] bg-[#FAF9F7] px-4 py-3">
                    <span className="font-display text-sm font-bold">
                      Categories ({menuCategories.length})
                    </span>
                    {caps.canEditFullMenu && (
                      <button
                        onClick={() => setShowAddCat((v) => !v)}
                        className="text-xs font-semibold text-[#D92B3A] hover:underline cursor-pointer"
                      >
                        + Add Category
                      </button>
                    )}
                  </div>

                  {caps.canEditFullMenu && showAddCat && (
                    <form onSubmit={handleCreateCategory} className="border-b border-[#E6E2DC] bg-[#FFF8F8] p-3 space-y-2">
                      <label className="block text-[11px] font-semibold text-[#141210]">New category name</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          autoFocus
                          required
                          value={newCatName}
                          onChange={(e) => setNewCatName(e.target.value)}
                          placeholder="e.g. Breakfast, Thali, Starters"
                          className="flex-1 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button type="submit" className="rounded-lg bg-[#D92B3A] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                          Add
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-[#F0ECE6]">
                    <button
                      onClick={() => setSelectedCategory('ALL')}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left text-xs transition-colors cursor-pointer ${
                        selectedCategory === 'ALL'
                          ? 'border-l-4 border-[#D92B3A] bg-[#D92B3A]/5 font-bold text-[#141210]'
                          : 'text-[#6B655E] hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <span>All Menu Items</span>
                      <span className="font-mono tabular-nums">({restMenu.length})</span>
                    </button>

                    {menuCategories.map((cat) => {
                      const count = restMenu.filter((m) => m.category.toLowerCase() === cat.toLowerCase()).length;
                      const active = selectedCategory.toLowerCase() === cat.toLowerCase();
                      const isRenaming = renamingCat === cat;

                      return (
                        <div
                          key={cat}
                          className={`group flex items-center justify-between gap-2 px-4 py-3 text-xs transition-colors ${
                            active
                              ? 'border-l-4 border-[#D92B3A] bg-[#D92B3A]/5 font-bold text-[#141210]'
                              : 'text-[#141210] hover:bg-[#FAF9F7]'
                          }`}
                        >
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (renameCatDraft.trim()) {
                                  renameMenuCategory(partnerRestaurant.id, cat, renameCatDraft);
                                  if (active) setSelectedCategory(renameCatDraft.trim());
                                }
                                setRenamingCat(null);
                              }}
                              className="flex flex-1 items-center gap-1.5"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={renameCatDraft}
                                onChange={(e) => setRenameCatDraft(e.target.value)}
                                className="flex-1 rounded border border-[#E6E2DC] bg-white px-2 py-1 text-xs font-normal"
                              />
                              <button type="submit" className="text-[#15803D] cursor-pointer" aria-label="Save">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" onClick={() => setRenamingCat(null)} className="text-[#6B655E] cursor-pointer" aria-label="Cancel">
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                onClick={() => setSelectedCategory(cat)}
                                className="min-w-0 flex-1 truncate text-left cursor-pointer"
                              >
                                {cat} <span className="font-mono font-normal text-[#6B655E]">({count})</span>
                              </button>
                              {caps.canEditFullMenu && (
                                <div className="flex shrink-0 items-center gap-1.5 opacity-80 group-hover:opacity-100">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingCat(cat);
                                      setRenameCatDraft(cat);
                                    }}
                                    className="rounded p-1 text-[#6B655E] hover:bg-white hover:text-[#141210] cursor-pointer"
                                    aria-label={`Rename ${cat}`}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCat(cat)}
                                    className="rounded p-1 text-[#6B655E] hover:bg-white hover:text-[#D92B3A] cursor-pointer"
                                    aria-label={`Delete ${cat}`}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* RIGHT PANE: Items inside Selected Category */}
                <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E2DC] bg-[#FAF9F7] px-5 py-3">
                    <div className="text-sm font-bold">
                      {selectedCategory === 'ALL' ? 'All Menu Items' : selectedCategory}{' '}
                      <span className="font-mono font-normal text-[#6B655E]">({visibleMenuItems.length})</span>
                    </div>
                    <button
                      onClick={() => openAddDish(selectedCategory === 'ALL' ? undefined : selectedCategory)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#D92B3A] hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        Add New Item {selectedCategory !== 'ALL' ? `in ${selectedCategory}` : ''}
                      </span>
                    </button>
                  </div>

                  {visibleMenuItems.length === 0 ? (
                    <div className="p-12 text-center space-y-3">
                      <p className="text-sm font-semibold text-[#141210]">
                        No items in {selectedCategory === 'ALL' ? 'your menu' : `"${selectedCategory}"`} yet
                      </p>
                      <p className="text-xs text-[#6B655E]">
                        Add your first food item with photo, ingredients, and add-ons.
                      </p>
                      <button
                        onClick={() => openAddDish(selectedCategory === 'ALL' ? undefined : selectedCategory)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add New Item
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F0ECE6]">
                      {visibleMenuItems.map((dish) => (
                        <div key={dish.id} className="flex flex-wrap items-start gap-4 p-4 hover:bg-[#FAF9F7]/60">
                          <FoodImage src={dish.imageUrl} alt={dish.name} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655E]">
                              <VegMark isVeg={dish.isVeg} showLabel />
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#141210]">{dish.name}</span>
                              {dish.isBestseller && (
                                <span className="text-[11px] font-semibold text-[#D92B3A]">Bestseller</span>
                              )}
                            </div>
                            <p className="font-mono text-xs font-bold tabular-nums text-[#141210]">
                              ₹{dish.price}
                              {dish.addons?.length > 0 && (
                                <span className="ml-1 font-sans font-normal text-[#6B655E]">
                                  + | customisable ({dish.addons.length} add-ons)
                                </span>
                              )}
                            </p>
                            <p className="line-clamp-1 text-xs text-[#6B655E]">{dish.description}</p>
                            <p className="text-[11px] text-[#6B655E]">
                              Category: <strong className="text-[#141210]">{dish.category}</strong> ·{' '}
                              {dish.includes?.length || 0} included items · {dish.prepTimeMins} min prep
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <button
                              onClick={() => toggleMenuItemAvailability(dish.id)}
                              className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                                dish.isAvailable ? 'bg-[#15803D]/10 text-[#15803D]' : 'bg-[#F4F1EC] text-[#6B655E]'
                              }`}
                            >
                              {dish.isAvailable ? 'In stock' : 'Sold out'}
                            </button>
                            {caps.canEditFullMenu && (
                              <>
                                <button
                                  onClick={() => openEditDish(dish)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  onClick={() => deleteMenuItem(dish.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px] text-[#D92B3A] cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* REPORTING TAB — Daily Sales Tracking & Business Reports */}
          {tab === 'reporting' && (
            <div className="space-y-6">
              {/* Sub-Tabs & Date Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E2DC] pb-3">
                <div className="flex items-center gap-5">
                  <button
                    onClick={() => setReportSubTab('daily')}
                    className={`pb-2 text-sm font-semibold transition-colors cursor-pointer ${
                      reportSubTab === 'daily'
                        ? 'border-b-2 border-[#D92B3A] text-[#141210]'
                        : 'text-[#6B655E] hover:text-[#141210]'
                    }`}
                  >
                    Live tracking (Daily sales)
                  </button>
                  <button
                    onClick={() => setReportSubTab('business')}
                    className={`pb-2 text-sm font-semibold transition-colors cursor-pointer ${
                      reportSubTab === 'business'
                        ? 'border-b-2 border-[#D92B3A] text-[#141210]'
                        : 'text-[#6B655E] hover:text-[#141210]'
                    }`}
                  >
                    Business reports
                  </button>
                </div>

                {reportSubTab === 'daily' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setReportDate(formatDateKey(0))}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        reportDate === formatDateKey(0)
                          ? 'bg-[#141210] text-white'
                          : 'border border-[#E6E2DC] bg-white text-[#6B655E]'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      onClick={() => setReportDate(formatDateKey(1))}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        reportDate === formatDateKey(1)
                          ? 'bg-[#141210] text-white'
                          : 'border border-[#E6E2DC] bg-white text-[#6B655E]'
                      }`}
                    >
                      Yesterday
                    </button>
                    <div className="flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1">
                      <Calendar className="h-3.5 w-3.5 text-[#6B655E]" />
                      <input
                        type="date"
                        value={reportDate}
                        onChange={(e) => setReportDate(e.target.value)}
                        className="text-xs font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={reportFromDate}
                      onChange={(e) => setReportFromDate(e.target.value)}
                      className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs font-mono"
                    />
                    <span className="text-xs text-[#6B655E]">to</span>
                    <input
                      type="date"
                      value={reportToDate}
                      onChange={(e) => setReportToDate(e.target.value)}
                      className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      onClick={handleExportReportCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </button>
                  </div>
                )}
              </div>

              {reportSubTab === 'daily' ? (
                <div className="space-y-6">
                  <p className="text-xs text-[#6B655E]">
                    Showing daily report for <strong className="font-mono text-[#141210]">{reportDate}</strong> alongside your 7-day trendline.
                  </p>

                  {/* Sales Overview Card (Zomato-inspired rows with sparklines) */}
                  <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white">
                    <div className="flex items-center justify-between border-b border-[#E6E2DC] px-6 py-4">
                      <h2 className="font-display text-base font-bold">Sales overview</h2>
                      <button
                        onClick={() => setReportSubTab('business')}
                        className="text-xs font-semibold text-[#D92B3A] hover:underline cursor-pointer"
                      >
                        See full breakdown →
                      </button>
                    </div>
                    <div className="divide-y divide-[#F0ECE6]">
                      {[
                        {
                          label: 'Sales',
                          value: `₹${reportDayStats.sales.toLocaleString('en-IN')}`,
                          key: 'sales' as const,
                          stroke: '#141210',
                          sub: `Net payout ₹${reportDayStats.netPayout.toLocaleString('en-IN')}`,
                        },
                        {
                          label: 'Delivered orders',
                          value: String(reportDayStats.deliveredCount),
                          key: 'orders' as const,
                          stroke: '#D92B3A',
                          sub: `${reportDayStats.totalOrders} total on ${reportDate}`,
                        },
                        {
                          label: 'AOV (Avg Order Value)',
                          value: `₹${reportDayStats.aov.toLocaleString('en-IN')}`,
                          key: 'aov' as const,
                          stroke: '#15803D',
                          sub: 'Average per valid order',
                        },
                      ].map((metric) => (
                        <div key={metric.label} className="grid grid-cols-12 items-center gap-4 px-6 py-4">
                          <div className="col-span-5 sm:col-span-4">
                            <p className="text-sm font-medium text-[#141210]">{metric.label}</p>
                            <p className="text-[11px] text-[#6B655E]">{metric.sub}</p>
                          </div>
                          <div className="hidden h-10 sm:col-span-5 sm:block">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={reportingTrend}>
                                <Line
                                  type="monotone"
                                  dataKey={metric.key}
                                  stroke={metric.stroke}
                                  strokeWidth={2}
                                  dot={{ r: 2 }}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="col-span-7 text-right sm:col-span-3">
                            <p className="font-mono text-xl font-bold tabular-nums text-[#141210]">{metric.value}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Customer Experience Card */}
                  <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white">
                    <div className="border-b border-[#E6E2DC] px-6 py-4">
                      <h2 className="font-display text-base font-bold">Customer Experience</h2>
                    </div>
                    <div className="divide-y divide-[#F0ECE6] text-sm">
                      <div className="flex items-center justify-between px-6 py-4">
                        <span className="font-medium">Ratings</span>
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-[#15803D] tabular-nums">
                          <Star className="h-4 w-4 fill-[#15803D]" /> {reportDayStats.avgRating} / 5.0
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-6 py-3.5 pl-10 text-xs">
                        <span className="text-[#6B655E]">Rejected / cancelled orders</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {reportDayStats.rejectedPct}% ({reportDayStats.cancelledCount})
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-6 py-3.5 pl-10 text-xs">
                        <span className="text-[#6B655E]">Complaints on {reportDate}</span>
                        <span className={`font-mono font-semibold tabular-nums ${reportDayStats.complaintsCount > 0 ? 'text-[#D92B3A]' : 'text-[#15803D]'}`}>
                          {reportDayStats.complaintsCount}
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-6 py-3.5 pl-10 text-xs">
                        <span className="text-[#6B655E]">Poor rated orders (≤ 3 stars)</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {reportDayStats.poorReviewsCount}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Exact Orders List for Selected Date */}
                  <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white">
                    <div className="border-b border-[#E6E2DC] bg-[#FAF9F7] px-6 py-3">
                      <h3 className="font-display text-sm font-bold">
                        Orders on {reportDate} ({reportDayOrders.length})
                      </h3>
                    </div>
                    {reportDayOrders.length === 0 ? (
                      <div className="p-10 text-center text-xs text-[#6B655E]">
                        No orders recorded on {reportDate}. Pick another date or click Yesterday to inspect previous sales.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[660px] text-left text-xs tabular-nums">
                          <thead className="border-b border-[#E6E2DC] text-[#6B655E]">
                            <tr>
                              <th className="px-5 py-3">Order</th>
                              <th className="px-5 py-3">Customer</th>
                              <th className="px-5 py-3">Items</th>
                              <th className="px-5 py-3 text-right">Subtotal</th>
                              <th className="px-5 py-3 text-right">Net Payout</th>
                              <th className="px-5 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0ECE6]">
                            {reportDayOrders.map((o) => (
                              <tr key={o.id}>
                                <td className="px-5 py-3 font-mono font-semibold">{o.orderNumber}</td>
                                <td className="px-5 py-3">{o.customerName}</td>
                                <td className="px-5 py-3 text-[#6B655E]">
                                  {o.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                                </td>
                                <td className="px-5 py-3 text-right font-mono">₹{o.subtotal}</td>
                                <td className="px-5 py-3 text-right font-mono font-semibold text-[#15803D]">₹{o.restaurantPayout}</td>
                                <td className="px-5 py-3 capitalize font-semibold">{o.status.replace(/_/g, ' ')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#E6E2DC] bg-white p-6">
                    <h3 className="font-display text-base font-semibold">Date-wise sales trend</h3>
                    <div className="mt-4 h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={[...businessReportRows].reverse()}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EDE9E2" />
                          <XAxis dataKey="dateKey" tick={{ fontSize: 11, fill: '#6B655E' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#6B655E' }} />
                          <Tooltip />
                          <Bar dataKey="gross" name="Gross Sales (₹)" fill="#141210" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="net" name="Net Payout (₹)" fill="#D92B3A" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-[#E6E2DC] bg-white">
                    <table className="w-full min-w-[700px] text-left text-xs tabular-nums">
                      <thead className="border-b border-[#E6E2DC] bg-[#FAF9F7] text-[#6B655E]">
                        <tr>
                          <th className="px-5 py-3">Date</th>
                          <th className="px-5 py-3 text-right">Orders</th>
                          <th className="px-5 py-3 text-right">Delivered</th>
                          <th className="px-5 py-3 text-right">Cancelled</th>
                          <th className="px-5 py-3 text-right">Gross Sales</th>
                          <th className="px-5 py-3 text-right">Commission</th>
                          <th className="px-5 py-3 text-right">Net Payout</th>
                          <th className="px-5 py-3 text-right">AOV</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0ECE6]">
                        {businessReportRows.map((row) => (
                          <tr key={row.dateKey} className="hover:bg-[#FAF9F7]">
                            <td className="px-5 py-3 font-mono font-semibold">{row.dateKey}</td>
                            <td className="px-5 py-3 text-right font-mono">{row.ordersCount}</td>
                            <td className="px-5 py-3 text-right font-mono text-[#15803D]">{row.delivered}</td>
                            <td className="px-5 py-3 text-right font-mono text-[#D92B3A]">{row.cancelled}</td>
                            <td className="px-5 py-3 text-right font-mono">₹{row.gross.toLocaleString('en-IN')}</td>
                            <td className="px-5 py-3 text-right font-mono text-[#6B655E]">₹{row.commission.toLocaleString('en-IN')}</td>
                            <td className="px-5 py-3 text-right font-mono font-semibold text-[#15803D]">₹{row.net.toLocaleString('en-IN')}</td>
                            <td className="px-5 py-3 text-right font-mono">₹{row.aov.toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PAYOUTS TAB */}
          {tab === 'payouts' && (
            <div className="space-y-6">
              {/* Linked Bank Account Banner */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6E2DC] bg-white p-5">
                <div className="flex items-start gap-3">
                  <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#D92B3A]" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-display text-sm font-bold text-[#141210]">
                      Payout Bank Account: {partnerRestaurant.bankName || 'Not added yet'}
                    </p>
                    <p className="font-mono text-[#6B655E]">
                      A/C: {partnerRestaurant.bankAccountNumber || '—'} · IFSC: {partnerRestaurant.bankIfsc || '—'}
                      {partnerRestaurant.upiId ? ` · UPI: ${partnerRestaurant.upiId}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setTab('profile')}
                  className="rounded-lg border border-[#E6E2DC] px-3 py-1.5 text-xs font-semibold hover:bg-[#F8F7F4] cursor-pointer"
                >
                  Edit bank details
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#6B655E]">Platform commission: {partnerRestaurant.commissionRate}%</p>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs" />
                  <span className="text-xs text-[#6B655E]">to</span>
                  <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs" />
                  <button onClick={handleExportCsv} className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5">
                  <p className="text-xs text-[#6B655E]">Orders</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{payoutTotals.orders}</p>
                </div>
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5">
                  <p className="text-xs text-[#6B655E]">Gross Sales</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums">₹{payoutTotals.gross.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5">
                  <p className="text-xs text-[#6B655E]">Commission</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#6B655E] tabular-nums">₹{payoutTotals.commission.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5">
                  <p className="text-xs text-[#6B655E]">Adjustments / Refunds</p>
                  <p
                    className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
                      payoutTotals.adjustments < 0
                        ? 'text-[#D92B3A]'
                        : payoutTotals.adjustments > 0
                        ? 'text-[#15803D]'
                        : 'text-[#6B655E]'
                    }`}
                  >
                    {payoutTotals.adjustments < 0
                      ? `−₹${Math.abs(payoutTotals.adjustments).toLocaleString('en-IN')}`
                      : payoutTotals.adjustments > 0
                      ? `+₹${payoutTotals.adjustments.toLocaleString('en-IN')}`
                      : '₹0'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5">
                  <p className="text-xs text-[#6B655E]">Net Payout</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#15803D] tabular-nums">₹{payoutTotals.net.toLocaleString('en-IN')}</p>
                </div>
              </div>

              {chartData.length > 0 && (
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-6">
                  <h3 className="font-display text-base font-semibold">Date-wise sales vs payout</h3>
                  <div className="mt-4 h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EDE9E2" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6B655E' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#6B655E' }} />
                        <Tooltip />
                        <Bar dataKey="Gross" fill="#141210" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Payout" fill="#D92B3A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-[#E6E2DC] bg-white">
                <table className="w-full min-w-[820px] text-left text-xs tabular-nums">
                  <thead className="border-b border-[#E6E2DC] bg-[#FAF9F7] text-[#6B655E]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Orders</th>
                      <th className="px-4 py-3 text-right">Gross</th>
                      <th className="px-4 py-3 text-right">Commission</th>
                      <th className="px-4 py-3 text-right">Adjustment</th>
                      <th className="px-4 py-3">Remark</th>
                      <th className="px-4 py-3 text-right">Net Payout</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">UTR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE6]">
                    {filteredPayouts.map((p) => {
                      const adj = p.adjustmentAmount || 0;
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono">{p.dateKey}</td>
                          <td className="px-4 py-3 text-right font-mono">{p.orderCount}</td>
                          <td className="px-4 py-3 text-right font-mono">₹{p.grossSales.toLocaleString('en-IN')}</td>
                          <td className="px-4 py-3 text-right font-mono text-[#6B655E]">₹{p.commissionDeducted.toLocaleString('en-IN')}</td>
                          <td
                            className={`px-4 py-3 text-right font-mono font-semibold ${
                              adj < 0 ? 'text-[#D92B3A]' : adj > 0 ? 'text-[#15803D]' : 'text-[#847D73]'
                            }`}
                          >
                            {adj < 0
                              ? `−₹${Math.abs(adj).toLocaleString('en-IN')}`
                              : adj > 0
                              ? `+₹${adj.toLocaleString('en-IN')}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3 max-w-[200px] text-[11px] text-[#6B655E]">
                            {p.adjustmentRemark || '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#15803D]">₹{p.netPayout.toLocaleString('en-IN')}</td>
                          <td className="px-4 py-3 capitalize font-semibold">{p.status}</td>
                          <td className="px-4 py-3 font-mono text-[#6B655E]">{p.utrReference || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REVIEWS TAB */}
          {tab === 'reviews' && (
            <div className="space-y-4">
              {restReviews.length === 0 ? (
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-12 text-center text-sm text-[#6B655E]">
                  No customer reviews yet.
                </div>
              ) : (
                restReviews.map((rev) => (
                  <div key={rev.id} className="rounded-2xl border border-[#E6E2DC] bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold">{rev.customerName}</p>
                        <p className="text-xs text-[#6B655E]">Order {rev.orderNumber}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#15803D]">
                        <Star className="h-3.5 w-3.5 fill-[#15803D]" /> {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-sm text-[#141210]">{rev.comment}</p>
                    {rev.restaurantReply ? (
                      <div className="rounded-lg bg-[#F8F7F4] p-3 text-xs">
                        <strong>Your reply:</strong> {rev.restaurantReply}
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replyDrafts[rev.id] || ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))}
                          placeholder="Write a polite reply..."
                          className="flex-1 rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs"
                        />
                        <button
                          onClick={() => {
                            if (!replyDrafts[rev.id]?.trim()) return;
                            replyToReview(rev.id, replyDrafts[rev.id]);
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: '' }));
                          }}
                          className="rounded-lg bg-[#141210] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          Reply
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* COMPLAINTS TAB */}
          {tab === 'complaints' && (
            <div className="space-y-4">
              {restComplaints.length === 0 ? (
                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-12 text-center text-sm text-[#6B655E]">
                  Zero complaints against your restaurant.
                </div>
              ) : (
                restComplaints.map((c) => (
                  <div key={c.id} className="rounded-2xl border border-[#E6E2DC] bg-white p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#D92B3A]">{c.category}</p>
                        <h3 className="font-display text-base font-semibold">
                          {c.customerName} {c.orderNumber ? `· ${c.orderNumber}` : ''}
                        </h3>
                        <p className="text-xs text-[#6B655E]">{c.customerPhone}</p>
                      </div>
                      <span className={`text-xs font-semibold capitalize ${c.status === 'resolved' ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                        {c.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm text-[#141210]">{c.description}</p>
                    {c.evidenceImage && (
                      <FoodImage src={c.evidenceImage} alt="Customer complaint proof" className="h-28 w-40 rounded-lg object-cover border border-[#E6E2DC]" />
                    )}
                    {c.refundDeducted && (
                      <div className="rounded-xl border border-[#D92B3A]/25 bg-[#FEF2F2] px-4 py-2.5 text-xs space-y-0.5">
                        <p className="font-bold text-[#D92B3A]">
                          Auto-deducted from payout: −₹{(c.refundAmount || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[#6B655E]">
                          Refunded to <strong className="text-[#141210]">{c.customerName}</strong>
                          {c.orderNumber ? ` (${c.orderNumber})` : ''} — Reason:{' '}
                          <strong className="text-[#141210]">{c.refundReason || c.category}</strong>
                        </p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={cmpNoteDrafts[c.id] ?? c.resolutionNote ?? ''}
                        onChange={(e) => setCmpNoteDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        placeholder="Add resolution note..."
                        className="flex-1 min-w-[200px] rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs"
                      />
                      <button
                        onClick={() => updateComplaintStatus(c.id, 'resolved', cmpNoteDrafts[c.id] || 'Resolved by restaurant')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* HELP & SUPPORT CENTER TAB */}
          {tab === 'help' && (
            <div className="space-y-6">
              {/* Top Support Contact Strip */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#16A34A]/35 bg-[#F0FDF4] p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#15803D]">
                    <MessageCircle className="h-4 w-4" />
                    <span className="text-xs font-bold uppercase tracking-wide">WhatsApp Chat</span>
                  </div>
                  <p className="font-mono text-base font-bold text-[#141210]">
                    {storeConfig.supportWhatsapp || storeConfig.supportPhone}
                  </p>
                  <p className="text-xs text-[#166534]">Fastest chat support for KYC, orders &amp; reactivation.</p>
                  <a
                    href={buildWhatsappUrl(
                      storeConfig.supportWhatsapp || storeConfig.supportPhone,
                      `Hello ${storeConfig.brandName} Support, I need help with my restaurant "${partnerRestaurant.name}".`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Chat on WhatsApp
                  </a>
                </div>

                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#D92B3A]">
                    <Phone className="h-4 w-4" />
                    <span className="text-xs font-bold uppercase tracking-wide">Call Partner Helpdesk</span>
                  </div>
                  <p className="font-mono text-base font-bold text-[#141210]">{storeConfig.supportPhone}</p>
                  <p className="text-xs text-[#6B655E]">Direct support for urgent order, rider, or suspension help.</p>
                  <a
                    href={`tel:${storeConfig.supportPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B91E2C]"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call Now
                  </a>
                </div>

                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#141210]">
                    <Mail className="h-4 w-4 text-[#D92B3A]" />
                    <span className="text-xs font-bold uppercase tracking-wide">Email Support</span>
                  </div>
                  <p className="truncate font-mono text-sm font-bold text-[#141210]">{storeConfig.supportEmail}</p>
                  <p className="text-xs text-[#6B655E]">Share FSSAI/PAN docs, payout statements, or written appeals.</p>
                  <a
                    href={`mailto:${storeConfig.supportEmail}?subject=${encodeURIComponent(`Partner Support - ${partnerRestaurant.name}`)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] hover:bg-[#F8F7F4]"
                  >
                    <Mail className="h-3.5 w-3.5" /> Send Email
                  </a>
                </div>

                <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className={`h-4 w-4 ${partnerRestaurant.status === 'approved' ? 'text-[#15803D]' : 'text-[#D92B3A]'}`} />
                    <span className="text-xs font-bold uppercase tracking-wide text-[#141210]">Account Status</span>
                  </div>
                  <p
                    className={`font-display text-lg font-bold capitalize ${
                      partnerRestaurant.status === 'approved'
                        ? 'text-[#15803D]'
                        : partnerRestaurant.status === 'pending'
                        ? 'text-[#B45309]'
                        : 'text-[#D92B3A]'
                    }`}
                  >
                    {partnerRestaurant.status}
                  </p>
                  <p className="text-xs text-[#6B655E] line-clamp-2">
                    {partnerRestaurant.status === 'suspended'
                      ? partnerRestaurant.suspensionReason || 'Account suspended — submit an appeal below.'
                      : partnerRestaurant.status === 'approved'
                      ? 'Your kitchen is approved and visible to customers when Online.'
                      : partnerRestaurant.rejectionReason || 'Waiting for approval — verification in progress.'}
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                {/* Raise Support Ticket / Appeal Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!ticketMessage.trim()) {
                      pushToast('Message required', 'Please describe your issue or appeal before sending.', 'default');
                      return;
                    }
                    submitPartnerTicket({
                      restaurantId: partnerRestaurant.id,
                      category: ticketCategory,
                      subject: ticketSubject.trim() || ticketCategory,
                      message: ticketMessage.trim(),
                    });
                    setTicketSubject('');
                    setTicketMessage('');
                  }}
                  className="lg:col-span-6 space-y-4 rounded-2xl border border-[#E6E2DC] bg-white p-6"
                >
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#141210]">
                      Raise Help Ticket or Suspension Appeal
                    </h2>
                    <p className="mt-1 text-xs text-[#6B655E]">
                      Messages go directly to {storeConfig.brandName} Support. You will see their reply right here.
                    </p>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#141210]">Issue Category</label>
                    <select
                      value={ticketCategory}
                      onChange={(e) => setTicketCategory(e.target.value as PartnerTicketCategory)}
                      className="mt-1 w-full rounded-xl border border-[#E6E2DC] bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="Suspension appeal">Suspension appeal / Reactivate ID</option>
                      <option value="Order or rider issue">Order or Rapido rider issue</option>
                      <option value="Payout or refund query">Payout / Settlement / Refund deduction query</option>
                      <option value="Menu or photo update">Menu / Price / Dish photo help</option>
                      <option value="KYC or bank update">FSSAI / PAN / Bank KYC update</option>
                      <option value="Technical or login help">Technical / Login / Password help</option>
                      <option value="Other">Other restaurant help</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#141210]">Subject</label>
                    <input
                      type="text"
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      placeholder="Short title (e.g., Request to reactivate ID / Order #ZHG-7483 payout query)"
                      className="mt-1 w-full rounded-xl border border-[#E6E2DC] px-3 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#141210]">
                      Describe your problem or appeal <span className="text-[#D92B3A]">*</span>
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      placeholder="Write clearly what happened, order number (if any), and steps you took to fix it..."
                      className="mt-1 w-full rounded-xl border border-[#E6E2DC] px-3 py-2.5 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D92B3A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#B91E2C] cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    Send to {storeConfig.brandName} Support
                  </button>
                </form>

                {/* Quick Restaurant Shortcuts + FAQs */}
                <div className="lg:col-span-6 space-y-5">
                  <div className="rounded-2xl border border-[#E6E2DC] bg-white p-6 space-y-3">
                    <h3 className="font-display text-base font-bold text-[#141210]">Quick Restaurant Shortcuts</h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setTab('profile')}
                        className="flex items-center gap-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3 text-left text-xs font-semibold text-[#141210] hover:bg-[#F0ECE6] cursor-pointer"
                      >
                        <FileText className="h-4 w-4 text-[#D92B3A] shrink-0" />
                        <span>Update KYC, FSSAI &amp; Bank Details</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('payouts')}
                        className="flex items-center gap-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3 text-left text-xs font-semibold text-[#141210] hover:bg-[#F0ECE6] cursor-pointer"
                      >
                        <Wallet className="h-4 w-4 text-[#15803D] shrink-0" />
                        <span>Check Payouts &amp; Refund Deductions</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('complaints')}
                        className="flex items-center gap-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3 text-left text-xs font-semibold text-[#141210] hover:bg-[#F0ECE6] cursor-pointer"
                      >
                        <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0" />
                        <span>View Customer Complaints ({openComplaintsCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('menu')}
                        className="flex items-center gap-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3 text-left text-xs font-semibold text-[#141210] hover:bg-[#F0ECE6] cursor-pointer"
                      >
                        <UtensilsCrossed className="h-4 w-4 text-[#141210] shrink-0" />
                        <span>Manage Menu, Stock &amp; Prices</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E6E2DC] bg-white p-6 space-y-3">
                    <h3 className="inline-flex items-center gap-2 font-display text-base font-bold text-[#141210]">
                      <HelpCircle className="h-4 w-4 text-[#D92B3A]" />
                      Partner FAQs &amp; Guidelines
                    </h3>
                    <div className="divide-y divide-[#F0ECE6]">
                      {[
                        {
                          q: 'Why was my restaurant ID suspended & how do I reactivate it?',
                          a: 'The exact reason appears in the red banner at the top of your dashboard. Fix the issue (e.g. packaging, hygiene, or KYC documents), then submit a "Suspension appeal" ticket here or call support. Once verified, your ID will be reactivated.',
                        },
                        {
                          q: 'How does the order preparation timer work?',
                          a: 'When you click Accept Order, an automatic countdown starts (15 minutes for regular orders, up to 30 minutes for large orders). Please mark "Order Ready" before time runs out to avoid delay alerts.',
                        },
                        {
                          q: 'Who assigns the delivery rider?',
                          a: `${storeConfig.brandName} Dispatch assigns the Rapido delivery rider. Until assigned, both you and the customer see "Assigning soon". Once assigned, the rider's name and phone number appear automatically.`,
                        },
                        {
                          q: 'Why was an amount deducted from my payout?',
                          a: 'If a customer raises a verified complaint (missing item, wrong order, food quality) and a refund is issued, that amount is automatically deducted from your payout with a clear reason visible under both Complaints and Sales & Payouts.',
                        },
                        {
                          q: 'What if I forget my partner login password?',
                          a: `Contact ${storeConfig.brandName} Support from your registered phone number. After verification, our team can reset or confirm your login details immediately.`,
                        },
                      ].map((faq, idx) => (
                        <div key={faq.q} className="py-2.5">
                          <button
                            type="button"
                            onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                            className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[#141210] cursor-pointer"
                          >
                            <span>{faq.q}</span>
                            <span className="shrink-0 font-mono text-[#D92B3A]">
                              {openFaqIdx === idx ? '−' : '+'}
                            </span>
                          </button>
                          {openFaqIdx === idx && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#6B655E]">{faq.a}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Ticket History */}
              <div className="space-y-3">
                <h3 className="font-display text-lg font-bold text-[#141210]">
                  Your Help Tickets &amp; Appeals ({restTickets.length})
                </h3>
                {restTickets.length === 0 ? (
                  <div className="rounded-2xl border border-[#E6E2DC] bg-white p-10 text-center text-sm text-[#6B655E]">
                    You haven&apos;t submitted any help tickets or appeals yet.
                  </div>
                ) : (
                  restTickets.map((t) => (
                    <div key={t.id} className="rounded-2xl border border-[#E6E2DC] bg-white p-5 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#D92B3A]">{t.ticketNumber}</span>
                            <span className="text-[11px] font-semibold text-[#6B655E]">{t.category}</span>
                            <span className="text-[11px] text-[#847D73]">
                              {new Date(t.createdAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <h4 className="mt-0.5 font-display text-base font-bold text-[#141210]">{t.subject}</h4>
                        </div>
                        <span
                          className={`text-xs font-bold capitalize ${
                            t.status === 'resolved'
                              ? 'text-[#15803D]'
                              : t.status === 'in_review'
                              ? 'text-[#B45309]'
                              : 'text-[#D92B3A]'
                          }`}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm text-[#141210] whitespace-pre-wrap">{t.message}</p>
                      {t.adminReply && (
                        <div className="rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-3 text-xs space-y-0.5">
                          <p className="font-bold text-[#15803D]">Reply from {storeConfig.brandName} Support:</p>
                          <p className="text-[#141210]">{t.adminReply}</p>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SHOP PROFILE & BANK DETAILS TAB */}
          {tab === 'profile' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!caps.canEditOutletSettings) {
                  pushToast('Read-only access', 'Staff can toggle outlet Online/Offline only.', 'alert');
                  return;
                }
                const nextSchedule = {
                  enabled: schedEnabled,
                  openTime: schedOpenTime || '11:00',
                  closeTime: schedCloseTime || '23:00',
                  closedDays: [...schedClosedDays].sort((a, b) => a - b),
                  lastAutoState: undefined,
                  lastAutoKey: undefined,
                };
                const evalNow = schedEnabled ? evaluateRestaurantSchedule(nextSchedule, new Date()) : null;
                updateRestaurantProfile(partnerRestaurant.id, {
                  name: profileName,
                  ownerPhone: profilePhone,
                  address: profileAddr,
                  lat: profileLat,
                  lng: profileLng,
                  openingHours: schedEnabled ? formatScheduleSummary(nextSchedule) : profileHours,
                  schedule: nextSchedule,
                  ...(schedEnabled && evalNow ? { isOpen: evalNow.shouldBeOpen } : {}),
                  deliveryTimeMins: Number(profileTime) || partnerRestaurant.deliveryTimeMins,
                  costForTwo: Number(profileCost) || partnerRestaurant.costForTwo,
                  coverImage: profileCover,
                  menuDocUrl: profileMenuDoc || undefined,
                  menuDocName: profileMenuDocName || undefined,
                  isPureVeg: profilePureVeg,
                  // Bank & KYC fields are locked once approved — only Verification Team can approve a change request
                  ...(isBankKycLocked
                    ? {}
                    : {
                        fssaiLicense: profileFssai,
                        fssaiDocUrl: profileFssaiDoc || undefined,
                        fssaiDocName: profileFssaiDocName || undefined,
                        gstNumber: profileGst,
                        panNumber: profilePan.toUpperCase(),
                        panDocUrl: profilePanDoc || undefined,
                        panDocName: profilePanDocName || undefined,
                        bankAccountHolder: profileBankHolder,
                        bankName: profileBankName,
                        bankAccountNumber: profileBankAcc,
                        bankIfsc: profileBankIfsc.toUpperCase(),
                        bankBranch: profileBankBranch,
                        upiId: profileUpi,
                      }),
                });
              }}
              className="max-w-3xl space-y-6 rounded-2xl border border-[#E6E2DC] bg-white p-6"
            >
              {!caps.canEditOutletSettings && (
                <div className="rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-2.5 text-xs font-semibold text-[#166534]">
                  Staff Mode: Shop details, timings &amp; Bank/KYC are view-only. Use the Online/Offline toggle at the top to open or close the outlet.
                </div>
              )}
              <fieldset disabled={!caps.canEditOutletSettings} className={`space-y-6 ${!caps.canEditOutletSettings ? 'opacity-80' : ''}`}>
              <div>
                <h2 className="font-display text-lg font-bold">Public shop details (visible to customers)</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-[#6B655E]">Restaurant Name</label>
                    <input type="text" value={profileName} onChange={(e) => setProfileName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Contact Phone (customers can call)</label>
                    <input type="tel" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Opening Hours</label>
                    <input type="text" value={profileHours} onChange={(e) => setProfileHours(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-[#6B655E]">Address</label>
                    <input type="text" value={profileAddr} onChange={(e) => setProfileAddr(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm" />
                  </div>
                  <div className={`sm:col-span-2 ${!caps.canEditOutletSettings ? 'pointer-events-none opacity-75' : ''}`}>
                    <LocationPickerMap
                      lat={profileLat}
                      lng={profileLng}
                      onChange={(coords, detected) => {
                        setProfileLat(coords.lat);
                        setProfileLng(coords.lng);
                        if (detected && !profileAddr.trim() && detected.line1) {
                          setProfileAddr([detected.line1, detected.area].filter(Boolean).join(', '));
                        }
                      }}
                      title="Shop Pickup GPS Location"
                      subtitle="Riders use this exact pin to reach your kitchen quickly. Drag to adjust or tap 'Use Current GPS'."
                      pinColor="red"
                      heightClass="h-56"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Delivery Time (mins)</label>
                    <input type="number" value={profileTime} onChange={(e) => setProfileTime(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Cost for two (₹)</label>
                    <input type="number" value={profileCost} onChange={(e) => setProfileCost(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono" />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5 pt-1">
                    <label className="block text-xs font-medium text-[#6B655E]">Restaurant Food Type (shown on customer app)</label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setProfilePureVeg(true)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                          profilePureVeg
                            ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                            : 'border-[#E6E2DC] bg-white text-[#6B655E]'
                        }`}
                      >
                        <VegMark isVeg={true} /> Pure Veg Restaurant
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfilePureVeg(false)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                          !profilePureVeg
                            ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                            : 'border-[#E6E2DC] bg-white text-[#6B655E]'
                        }`}
                      >
                        <VegMark isVeg={false} /> Veg &amp; Non-Veg Kitchen
                      </button>
                    </div>
                  </div>
                </div>
                <div className="mt-4 space-y-2 rounded-xl border border-[#E6E2DC] bg-[#F8F7F4] p-3.5">
                  <p className="text-xs font-bold text-[#141210]">Shop Photo / Cover Image</p>
                  <div className="flex flex-wrap items-center gap-4">
                    <FoodImage src={profileCover} alt="Shop photo" className="h-16 w-24 shrink-0 rounded-lg object-cover border border-[#E6E2DC]" />
                    <div className="min-w-[200px] flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Upload Shop Image</span>
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setProfileCover)} />
                        </label>
                        <span className="text-[11px] font-mono text-[#6B655E]">
                          {getImageStorageLabel(profileCover)}
                        </span>
                      </div>
                      <input
                        type="url"
                        value={profileCover.startsWith('data:') ? '' : profileCover}
                        onChange={(e) => e.target.value && setProfileCover(e.target.value.trim())}
                        placeholder="Recommended: paste direct shop image URL..."
                        className="block w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E2DC] bg-[#F8F7F4] p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#141210]">Menu Card (PDF / Image)</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#6B655E]">
                      {profileMenuDoc ? `Uploaded: ${profileMenuDocName || 'menu-card'}` : 'Upload your restaurant menu card PDF or photo.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {profileMenuDoc && (
                      <a
                        href={profileMenuDoc}
                        download={profileMenuDocName || 'menu-card'}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#FAF9F7]"
                      >
                        <Download className="h-3.5 w-3.5" /> View
                      </a>
                    )}
                    <label className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${profileMenuDoc ? 'border-[#15803D] bg-[#15803D]/10 text-[#15803D]' : 'border-[#141210] bg-white text-[#141210]'}`}>
                      <Upload className="h-3.5 w-3.5" />
                      <span>{profileMenuDoc ? 'Replace Menu' : 'Upload Menu PDF/Img'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => handleDocUpload(e, setProfileMenuDoc, setProfileMenuDocName)}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Automatic Time-Slot & Weekly Off Schedule */}
              <div className="border-t border-[#F0ECE6] pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#141210]">
                      <Clock className="h-4 w-4 text-[#D92B3A]" />
                      Auto-Schedule: Opening Slot &amp; Weekly Off Days
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6B655E]">
                      Set when your kitchen opens/closes and which days are off. Your shop will automatically switch Online/Offline and notify you.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-[#FAF9F7] px-3 py-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={schedEnabled}
                      onChange={(e) => setSchedEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#D92B3A]"
                    />
                    <span>{schedEnabled ? 'Auto-Schedule ON' : 'Auto-Schedule OFF'}</span>
                  </label>
                </div>

                <div className={`space-y-4 rounded-2xl border p-4 ${schedEnabled ? 'border-[#15803D]/30 bg-[#F0FDF4]/50' : 'border-[#E6E2DC] bg-[#FAF9F7]'}`}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold text-[#141210]">Daily Open Time (Auto Online)</label>
                      <input
                        type="time"
                        value={schedOpenTime}
                        onChange={(e) => setSchedOpenTime(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#141210]">Daily Close Time (Auto Offline)</label>
                      <input
                        type="time"
                        value={schedCloseTime}
                        onChange={(e) => setSchedCloseTime(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#141210]">
                      Select Weekly Off Days (Tap days your shop stays closed)
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {DAY_LABELS.map((label, dayIdx) => {
                        const isOff = schedClosedDays.includes(dayIdx);
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() =>
                              setSchedClosedDays((prev) =>
                                prev.includes(dayIdx)
                                  ? prev.filter((d) => d !== dayIdx)
                                  : [...prev, dayIdx]
                              )
                            }
                            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              isOff
                                ? 'border-[#D92B3A] bg-[#D92B3A] text-white'
                                : 'border-[#E6E2DC] bg-white text-[#141210] hover:border-[#15803D] hover:text-[#15803D]'
                            }`}
                          >
                            {label} {isOff ? '· OFF' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(() => {
                    const preview = evaluateRestaurantSchedule(
                      {
                        enabled: schedEnabled,
                        openTime: schedOpenTime,
                        closeTime: schedCloseTime,
                        closedDays: schedClosedDays,
                      },
                      new Date()
                    );
                    return (
                      <div className="rounded-xl border border-[#E6E2DC] bg-white px-3.5 py-2.5 text-xs space-y-1">
                        <p className="font-semibold text-[#141210]">
                          Closed daily: <span className="font-mono text-[#D92B3A]">{formatTime12h(schedCloseTime)} → {formatTime12h(schedOpenTime)}</span>
                          {schedClosedDays.length > 0 && (
                            <span className="ml-2 text-[#6B655E]">
                              · Weekly off: {schedClosedDays.sort((a, b) => a - b).map((d) => DAY_LABELS[d]).join(', ')}
                            </span>
                          )}
                        </p>
                        <p className={preview.shouldBeOpen ? 'font-medium text-[#15803D]' : 'font-medium text-[#B45309]'}>
                          {schedEnabled ? preview.statusText : 'Turn ON Auto-Schedule above and click Save to automate Online/Offline + alerts.'}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Bank & Legal Details for Payout Settlement (LOCKED after approval) */}
              <div className="border-t border-[#F0ECE6] pt-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold">
                      {isBankKycLocked && <Lock className="h-4 w-4 text-[#15803D]" />}
                      Bank, KYC &amp; Payout Details
                    </h2>
                    <p className="text-xs text-[#6B655E]">
                      {isBankKycLocked
                        ? 'Verified & locked after approval to avoid mismatches. Submit a change request to update any field.'
                        : 'Shared securely with Zhingat Support to settle your payouts. Not visible to customers.'}
                    </p>
                  </div>
                  {isBankKycLocked && caps.canRequestBankKyc && (
                    <button
                      type="button"
                      onClick={openBankChangeModal}
                      disabled={Boolean(pendingChangeRequest)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                        pendingChangeRequest
                          ? 'border border-[#E6E2DC] bg-[#F5F4F1] text-[#847D73] cursor-not-allowed'
                          : 'bg-[#141210] text-white hover:bg-[#2B2723] cursor-pointer'
                      }`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {pendingChangeRequest ? 'Change Request Pending' : 'Request Change / Update'}
                    </button>
                  )}
                  {isBankKycLocked && !caps.canRequestBankKyc && (
                    <span className="rounded-lg bg-[#F5F4F1] px-3 py-1.5 text-[11px] font-semibold text-[#6B655E]">
                      Owner only for Bank/KYC changes
                    </span>
                  )}
                </div>

                {isBankKycLocked && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      Details Locked — Protected from accidental edits
                    </span>
                    <span className="text-[11px] text-[#15803D]">Approval required to update</span>
                  </div>
                )}

                {pendingChangeRequest && (
                  <div className="rounded-xl border border-[#D97706]/35 bg-[#FFFBEB] p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[#92400E]">
                        Pending Update Request ({pendingChangeRequest.requestNumber}) — Waiting for Approval
                      </p>
                      <span className="text-[11px] text-[#B45309]">
                        {new Date(pendingChangeRequest.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[#78350F]">
                      <strong>Reason:</strong> {pendingChangeRequest.reason}
                    </p>
                    <div className="divide-y divide-[#FDE68A] rounded-lg border border-[#FDE68A] bg-white px-3">
                      {(Object.keys(pendingChangeRequest.requestedValues) as (keyof BankKycPatch)[]).map((k) => (
                        <div key={k} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11px]">
                          <span className="font-semibold text-[#6B655E]">{BANK_KYC_LABELS[k]}</span>
                          <span>
                            <span className="font-mono line-through text-[#847D73]">
                              {pendingChangeRequest.currentValues[k] || 'Empty'}
                            </span>{' '}
                            →{' '}
                            <span className="font-mono font-bold text-[#141210]">
                              {pendingChangeRequest.requestedValues[k] || 'Empty'}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!pendingChangeRequest && restChangeRequests.length > 0 && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
                      restChangeRequests[0].status === 'approved'
                        ? 'border-[#15803D]/25 bg-[#F0FDF4] text-[#166534]'
                        : 'border-[#D92B3A]/25 bg-[#FEF2F2] text-[#991B1B]'
                    }`}
                  >
                    <p className="font-bold">
                      Last request ({restChangeRequests[0].requestNumber}) —{' '}
                      {restChangeRequests[0].status === 'approved' ? 'APPROVED & UPDATED' : 'REJECTED'}
                    </p>
                    <p>
                      <strong>{restChangeRequests[0].status === 'approved' ? 'Approval Message:' : 'Rejection Reason:'}</strong>{' '}
                      {restChangeRequests[0].adminNote || 'Reviewed by Zhingat Verification Team.'}
                    </p>
                    <a
                      href={buildWhatsappUrl(
                        storeConfig.supportWhatsapp || storeConfig.supportPhone,
                        `Hello ${storeConfig.brandName} Support, regarding Bank/KYC request ${restChangeRequests[0].requestNumber} for ${partnerRestaurant.name}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 pt-1 font-bold text-[#15803D] underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Chat on WhatsApp about this request
                    </a>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Account Holder Name</label>
                    <input
                      type="text"
                      value={profileBankHolder}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileBankHolder(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Bank Name</label>
                    <input
                      type="text"
                      value={profileBankName}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileBankName(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Account Number</label>
                    <input
                      type="text"
                      value={profileBankAcc}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileBankAcc(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">IFSC Code</label>
                    <input
                      type="text"
                      value={profileBankIfsc}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileBankIfsc(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">Branch Name</label>
                    <input
                      type="text"
                      value={profileBankBranch}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileBankBranch(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">UPI ID (optional)</label>
                    <input
                      type="text"
                      value={profileUpi}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileUpi(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">FSSAI License No.</label>
                    <input
                      type="text"
                      value={profileFssai}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileFssai(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">GSTIN</label>
                    <input
                      type="text"
                      value={profileGst}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfileGst(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B655E]">PAN Number</label>
                    <input
                      type="text"
                      value={profilePan}
                      disabled={isBankKycLocked}
                      onChange={(e) => setProfilePan(e.target.value)}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase ${
                        isBankKycLocked ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#6B655E] cursor-not-allowed' : 'border-[#E6E2DC]'
                      }`}
                    />
                  </div>
                </div>

                {!isBankKycLocked && (
                  <div className="space-y-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-4">
                    <p className="text-xs font-bold text-[#141210]">
                      Upload / Replace KYC Documents (FSSAI &amp; PAN)
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-[#E6E2DC] bg-white p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-[#141210]">FSSAI Certificate</p>
                        <p className="truncate text-[10px] text-[#6B655E]">
                          {profileFssaiDocName || (profileFssaiDoc ? 'Uploaded ✓' : 'Not uploaded yet')}
                        </p>
                        <label className="inline-flex items-center gap-1 rounded-md bg-[#141210] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                          <Upload className="h-3 w-3" />
                          <span>{profileFssaiDoc ? 'Replace' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            className="hidden"
                            onChange={(e) => handleDocUpload(e, setProfileFssaiDoc, setProfileFssaiDocName)}
                          />
                        </label>
                      </div>
                      <div className="rounded-lg border border-[#E6E2DC] bg-white p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-[#141210]">PAN Card</p>
                        <p className="truncate text-[10px] text-[#6B655E]">
                          {profilePanDocName || (profilePanDoc ? 'Uploaded ✓' : 'Not uploaded yet')}
                        </p>
                        <label className="inline-flex items-center gap-1 rounded-md bg-[#141210] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                          <Upload className="h-3 w-3" />
                          <span>{profilePanDoc ? 'Replace' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            className="hidden"
                            onChange={(e) => handleDocUpload(e, setProfilePanDoc, setProfilePanDocName)}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              </fieldset>
              {caps.canEditOutletSettings && (
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" className="rounded-lg bg-[#D92B3A] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer">
                    {isBankKycLocked ? 'Save shop details & schedule' : 'Save shop & bank details'}
                  </button>
                  {partnerRestaurant.status === 'rejected' && (
                    <button
                      type="button"
                      onClick={openResubmitModal}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#166534] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Re-submit for Approval
                    </button>
                  )}
                </div>
              )}
            </form>
          )}

          {/* TEAM & ROLES TAB — Zomato-style Contact Details with Owner / Manager / Staff Permissions */}
          {tab === 'team' && (() => {
            const q = teamSearch.trim().toLowerCase();
            const qDigits = q.replace(/\D/g, '');
            const allMembers = partnerRestaurant.teamMembers || [];
            const matchesSearch = (name: string, phone: string, email?: string) => {
              if (!q) return true;
              if (name.toLowerCase().includes(q)) return true;
              if (email && email.toLowerCase().includes(q)) return true;
              if (phone.toLowerCase().includes(q)) return true;
              if (qDigits && phone.replace(/\D/g, '').includes(qDigits)) return true;
              return false;
            };
            const showOwner = matchesSearch(
              partnerRestaurant.ownerName,
              partnerRestaurant.ownerPhone,
              partnerRestaurant.ownerEmail
            );
            const managers = allMembers.filter(
              (m) => m.role === 'manager' && matchesSearch(m.name, m.phone, m.email)
            );
            const staffList = allMembers.filter(
              (m) => m.role === 'staff' && matchesSearch(m.name, m.phone, m.email)
            );

            const renderMemberRow = (m: PartnerTeamMember) => {
              const initials = m.name
                .split(/\s+/)
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              const canEdit = caps.canEditMember(m.role);
              const canDel = caps.canDeleteMember(m.role);
              const loginShareMsg = `Hello ${m.name}, you have been added as *${PARTNER_ROLE_LABELS[m.role]}* for *${partnerRestaurant.name}* on ${storeConfig.brandName} Partner.\nLogin Mobile: ${m.phone}\nPIN: ${m.password}\nLink: ${window.location.origin}/partner`;
              return (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        m.role === 'manager'
                          ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                          : 'bg-[#DCFCE7] text-[#15803D]'
                      }`}
                    >
                      {initials || 'U'}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#141210]">{m.name}</p>
                      <p className="font-mono text-xs text-[#6B655E]">{m.phone}</p>
                      {m.email ? (
                        <p className="truncate text-[11px] text-[#6B655E]">{m.email}</p>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() => openEditMemberModal(m)}
                          className="text-[11px] font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Add email address
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={buildWhatsappUrl(m.phone, loginShareMsg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#15803D] hover:bg-[#16A34A]/20"
                      title="Send login details on WhatsApp"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Send Login</span>
                    </a>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEditMemberModal(m)}
                        className="rounded-lg border border-[#E6E2DC] bg-white p-1.5 text-[#1D4ED8] hover:bg-[#F8F7F4] cursor-pointer"
                        title="Edit user"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canDel && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMember(m)}
                        className="rounded-lg border border-[#E6E2DC] bg-white p-1.5 text-[#D92B3A] hover:bg-[#FEF2F2] cursor-pointer"
                        title="Remove user"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <div className="max-w-4xl space-y-5">
                {/* Search + Invite new user header */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E2DC] bg-white p-4">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B655E]" />
                    <input
                      type="text"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder="Search using name, email or phone number"
                      className="w-full rounded-lg border border-[#E6E2DC] bg-[#F8F7F4] py-2 pl-9 pr-3 text-sm focus:border-[#D92B3A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddMemberModal(caps.canAddManager ? 'manager' : 'staff')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    Invite new user
                  </button>
                </div>

                {/* Owner Section */}
                <section className="rounded-2xl border border-[#E6E2DC] bg-white px-5 py-4">
                  <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-2.5">
                    <h2 className="font-display text-sm font-bold text-[#141210]">Owner</h2>
                    <button
                      type="button"
                      onClick={() => setPermDrawerRole('owner')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      View permissions
                    </button>
                  </div>
                  {showOwner ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-sm font-bold text-white">
                          {(partnerRestaurant.ownerName || 'O')[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#141210]">{partnerRestaurant.ownerName}</p>
                          <p className="font-mono text-xs text-[#6B655E]">{partnerRestaurant.ownerPhone}</p>
                          <p className="truncate text-[11px] text-[#6B655E]">{partnerRestaurant.ownerEmail}</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-[#141210] px-2.5 py-1 text-[10px] font-bold text-white">
                        Full Access
                      </span>
                    </div>
                  ) : (
                    <p className="py-3 text-xs text-[#6B655E]">No matching owner found.</p>
                  )}
                </section>

                {/* Manager Section */}
                <section className="rounded-2xl border border-[#E6E2DC] bg-white px-5 py-4">
                  <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-2.5">
                    <h2 className="font-display text-sm font-bold text-[#141210]">
                      Manager ({allMembers.filter((m) => m.role === 'manager').length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPermDrawerRole('manager')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      View permissions
                    </button>
                  </div>
                  {managers.length === 0 ? (
                    <p className="py-4 text-xs text-[#6B655E]">
                      No one added as manager yet.{' '}
                      {caps.canAddManager && (
                        <button
                          type="button"
                          onClick={() => openAddMemberModal('manager')}
                          className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Add a manager now.
                        </button>
                      )}
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0ECE6]">{managers.map(renderMemberRow)}</div>
                  )}
                </section>

                {/* Staff Section */}
                <section className="rounded-2xl border border-[#E6E2DC] bg-white px-5 py-4">
                  <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-2.5">
                    <h2 className="font-display text-sm font-bold text-[#141210]">
                      Staff ({allMembers.filter((m) => m.role === 'staff').length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPermDrawerRole('staff')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      View permissions
                    </button>
                  </div>
                  {staffList.length === 0 ? (
                    <p className="py-4 text-xs text-[#6B655E]">
                      No one added as staff yet.{' '}
                      <button
                        type="button"
                        onClick={() => openAddMemberModal('staff')}
                        className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        Invite someone now.
                      </button>
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0ECE6]">{staffList.map(renderMemberRow)}</div>
                  )}
                </section>
              </div>
            );
          })()}
        </main>
      </div>

      {/* Fix & Re-submit Rejected Application Modal */}
      {resubmitModalOpen && partnerRestaurant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleConfirmResubmit}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE6] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#D92B3A]">
                  Re-submit Application
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[#141210]">
                  Fix Details &amp; Re-upload Documents
                </h3>
                <p className="text-xs text-[#6B655E]">
                  Once re-submitted, your restaurant returns to &quot;Waiting for Approval&quot; for quick verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResubmitModalOpen(false)}
                className="rounded-lg p-1 text-[#6B655E] hover:bg-[#F4F1EC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {partnerRestaurant.rejectionReason && (
              <div className="rounded-xl border border-[#D92B3A]/25 bg-[#FEF2F2] px-4 py-3 text-xs">
                <p className="font-bold uppercase tracking-wide text-[#D92B3A]">Reason for Rejection</p>
                <p className="mt-1 text-sm font-medium text-[#141210]">{partnerRestaurant.rejectionReason}</p>
              </div>
            )}

            {resubmitError && (
              <p className="rounded-lg border border-[#D92B3A]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#D92B3A]">
                {resubmitError}
              </p>
            )}

            <div className="space-y-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-4">
              <p className="text-xs font-bold text-[#141210]">Upload / Replace Documents (Auto-compressed, PDF also supported)</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E6E2DC] bg-white p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[#141210]">FSSAI Certificate *</p>
                  <p className="truncate text-[10px] text-[#6B655E]">
                    {resubmitForm.fssaiDocName || (resubmitForm.fssaiDocUrl ? 'Uploaded ✓' : 'Missing — required')}
                  </p>
                  <label className="inline-flex items-center gap-1 rounded-md bg-[#D92B3A] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                    <Upload className="h-3 w-3" />
                    <span>{resubmitForm.fssaiDocUrl ? 'Replace FSSAI' : 'Upload FSSAI'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) =>
                        handleDocUpload(
                          e,
                          (url) => {
                            setResubmitForm((p) => ({ ...p, fssaiDocUrl: url }));
                            setResubmitError('');
                          },
                          (name) => setResubmitForm((p) => ({ ...p, fssaiDocName: name }))
                        )
                      }
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-[#E6E2DC] bg-white p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[#141210]">PAN Card</p>
                  <p className="truncate text-[10px] text-[#6B655E]">
                    {resubmitForm.panDocName || (resubmitForm.panDocUrl ? 'Uploaded ✓' : 'Not uploaded')}
                  </p>
                  <label className="inline-flex items-center gap-1 rounded-md bg-[#141210] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                    <Upload className="h-3 w-3" />
                    <span>{resubmitForm.panDocUrl ? 'Replace PAN' : 'Upload PAN'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) =>
                        handleDocUpload(
                          e,
                          (url) => setResubmitForm((p) => ({ ...p, panDocUrl: url })),
                          (name) => setResubmitForm((p) => ({ ...p, panDocName: name }))
                        )
                      }
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-[#E6E2DC] bg-white p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[#141210]">Menu Card (PDF / Image)</p>
                  <p className="truncate text-[10px] text-[#6B655E]">
                    {resubmitForm.menuDocName || (resubmitForm.menuDocUrl ? 'Uploaded ✓' : 'Not uploaded')}
                  </p>
                  <label className="inline-flex items-center gap-1 rounded-md bg-[#141210] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                    <Upload className="h-3 w-3" />
                    <span>{resubmitForm.menuDocUrl ? 'Replace Menu' : 'Upload Menu'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) =>
                        handleDocUpload(
                          e,
                          (url) => setResubmitForm((p) => ({ ...p, menuDocUrl: url })),
                          (name) => setResubmitForm((p) => ({ ...p, menuDocName: name }))
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-[#6B655E]">Restaurant Name</label>
                <input
                  type="text"
                  value={resubmitForm.name}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">Name as per PAN Card</label>
                <input
                  type="text"
                  value={resubmitForm.ownerName}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, ownerName: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">FSSAI License No. *</label>
                <input
                  type="text"
                  value={resubmitForm.fssaiLicense}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, fssaiLicense: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">PAN Number</label>
                <input
                  type="text"
                  value={resubmitForm.panNumber}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">GSTIN</label>
                <input
                  type="text"
                  value={resubmitForm.gstNumber}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, gstNumber: e.target.value.toUpperCase() }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">Bank Account Holder Name</label>
                <input
                  type="text"
                  value={resubmitForm.bankAccountHolder}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, bankAccountHolder: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">Bank Name</label>
                <input
                  type="text"
                  value={resubmitForm.bankName}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, bankName: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">Account Number</label>
                <input
                  type="text"
                  value={resubmitForm.bankAccountNumber}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, bankAccountNumber: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6B655E]">IFSC Code</label>
                <input
                  type="text"
                  value={resubmitForm.bankIfsc}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, bankIfsc: e.target.value.toUpperCase() }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-[#6B655E]">Shop Address</label>
                <input
                  type="text"
                  value={resubmitForm.address}
                  onChange={(e) => setResubmitForm((p) => ({ ...p, address: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#141210]">Note about what you fixed (optional)</label>
              <textarea
                rows={2}
                value={resubmitNote}
                onChange={(e) => setResubmitNote(e.target.value)}
                placeholder="e.g. Uploaded a clear FSSAI certificate photo and corrected bank holder name."
                className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#F0ECE6] pt-3">
              <button
                type="button"
                onClick={() => setResubmitModalOpen(false)}
                className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-5 py-2 text-xs font-bold text-white hover:bg-[#166534] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Re-submit for Approval
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bank & KYC Change Request Modal */}
      {changeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = submitProfileChangeRequest({
                restaurantId: partnerRestaurant.id,
                requestedValues: {
                  ...changeForm,
                  bankIfsc: (changeForm.bankIfsc || '').toUpperCase(),
                  gstNumber: (changeForm.gstNumber || '').toUpperCase(),
                  panNumber: (changeForm.panNumber || '').toUpperCase(),
                },
                reason: changeReason,
                proofDocUrl: changeProofUrl || undefined,
                proofDocName: changeProofName || undefined,
              });
              if (!res.ok) {
                setChangeError(res.error || 'Could not submit request.');
                return;
              }
              setChangeModalOpen(false);
            }}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE6] pb-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#D92B3A]">
                  <Lock className="h-3.5 w-3.5" /> Approval-Gated Update
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[#141210]">
                  Request Bank / KYC Details Change
                </h3>
                <p className="text-xs text-[#6B655E]">
                  Edit only the field(s) you want to update. Your current details stay locked until your request is approved.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChangeModalOpen(false)}
                className="rounded-lg p-1 text-[#6B655E] hover:bg-[#F4F1EC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {changeError && (
              <p className="rounded-lg border border-[#D92B3A]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#D92B3A]">
                {changeError}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {([
                { key: 'bankAccountHolder', label: 'Account Holder Name', mono: false },
                { key: 'bankName', label: 'Bank Name', mono: false },
                { key: 'bankAccountNumber', label: 'Account Number', mono: true },
                { key: 'bankIfsc', label: 'IFSC Code', mono: true, upper: true },
                { key: 'bankBranch', label: 'Branch Name', mono: false },
                { key: 'upiId', label: 'UPI ID', mono: true },
                { key: 'fssaiLicense', label: 'FSSAI License No.', mono: true },
                { key: 'gstNumber', label: 'GSTIN', mono: true, upper: true },
                { key: 'panNumber', label: 'PAN Number', mono: true, upper: true },
              ] as const).map((field) => (
                <div key={field.key}>
                  <label className="text-xs font-medium text-[#6B655E]">{field.label}</label>
                  <input
                    type="text"
                    value={changeForm[field.key] ?? ''}
                    onChange={(e) => {
                      const val = 'upper' in field && field.upper ? e.target.value.toUpperCase() : e.target.value;
                      setChangeForm((prev) => ({ ...prev, [field.key]: val }));
                      if (changeError) setChangeError('');
                    }}
                    className={`mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm ${field.mono ? 'font-mono' : ''}`}
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="text-xs font-semibold text-[#141210]">
                Reason for change <span className="text-[#D92B3A]">*</span>
              </label>
              <textarea
                required
                rows={2}
                value={changeReason}
                onChange={(e) => {
                  setChangeReason(e.target.value);
                  if (changeError) setChangeError('');
                }}
                placeholder="e.g. Old bank account closed, switching payouts to new HDFC account..."
                className="mt-1 w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#C8C1B7] bg-[#FAF9F7] px-4 py-3 text-xs">
              <div>
                <p className="font-semibold text-[#141210]">Supporting Proof (Optional — passbook, cheque, FSSAI/PAN)</p>
                <p className="text-[11px] text-[#6B655E]">
                  {changeProofName ? `Attached: ${changeProofName}` : 'Images auto-compress to tiny KB. PDFs also supported.'}
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>{changeProofName ? 'Replace File' : 'Upload Proof'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => handleDocUpload(e, setChangeProofUrl, setChangeProofName)}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#F0ECE6] pt-3">
              <button
                type="button"
                onClick={() => setChangeModalOpen(false)}
                className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-5 py-2 text-xs font-bold text-white hover:bg-[#B91E2C] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Submit Change Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LOUD INCOMING ORDER POPUP ALERT MODAL (with Full Food Images + Accept/Reject) */}
      {activeAlertOrder && !rejectOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-[#D92B3A] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#D92B3A] px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 animate-pulse">
                  <BellRing className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-lg font-bold leading-tight">New Order Received!</p>
                  <p className="font-mono text-xs text-white/90">
                    {activeAlertOrder.orderNumber} · {activeAlertOrder.paymentMethod}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedAlertIds((prev) => [...prev, activeAlertOrder.id])}
                title="Minimize alert"
                aria-label="Minimize alert"
                className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Customer Info */}
              <div className="rounded-xl bg-[#F8F7F4] p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-base font-bold text-[#141210]">
                    {activeAlertOrder.customerName}
                  </p>
                  <a
                    href={`tel:${activeAlertOrder.customerPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 font-mono font-semibold text-[#D92B3A] border border-[#E6E2DC]"
                  >
                    <Phone className="h-3 w-3" /> {activeAlertOrder.customerPhone}
                  </a>
                </div>
                <p className="flex items-start gap-1.5 text-[#6B655E]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D92B3A]" />
                  <span>{activeAlertOrder.deliveryAddress}</span>
                </p>
              </div>

              {/* Ordered Items with Crisp Large Photos */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wide text-[#6B655E]">
                  Order Items ({activeAlertOrder.items.length})
                </p>
                {activeAlertOrder.items.map((item, idx) => (
                  <div
                    key={`${item.menuItemId}-${idx}`}
                    className="flex gap-3 rounded-xl border border-[#E6E2DC] bg-white p-3"
                  >
                    <FoodImage
                      src={getOrderItemImage(item)}
                      alt={item.name}
                      className="h-20 w-20 shrink-0 rounded-xl object-cover border border-[#E6E2DC]"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-sm text-[#141210]">
                          <VegMark isVeg={item.isVeg} />
                          <span>
                            {item.quantity}x {item.name}
                          </span>
                        </span>
                        <span className="font-mono text-sm font-bold shrink-0">
                          ₹{item.price * item.quantity}
                        </span>
                      </div>
                      {item.selectedAddons && item.selectedAddons.length > 0 && (
                        <p className="mt-1 text-[11px] text-[#6B655E]">
                          <strong>Add-ons:</strong>{' '}
                          {item.selectedAddons.map((a) => `${a.name} (+₹${a.price})`).join(', ')}
                        </p>
                      )}
                      {item.addonNote && (
                        <p className="mt-1 rounded bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                          Note: {item.addonNote}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {activeAlertOrder.notes && (
                <div className="rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                  <strong>Customer note:</strong> {activeAlertOrder.notes}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F0FDF4] px-4 py-3 text-sm tabular-nums">
                <span className="text-[#166534]">
                  Total Bill: <strong className="font-mono">₹{activeAlertOrder.totalAmount}</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B45309]">
                  <Clock className="h-3.5 w-3.5" />
                  Prep Time: {activeAlertOrder.prepTimeMins || calculatePrepTimeMins(activeAlertOrder.items, activeAlertOrder.subtotal)} min
                </span>
                <span className="font-bold text-[#15803D]">
                  Your Payout: <span className="font-mono">₹{activeAlertOrder.restaurantPayout}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#F0ECE6] bg-[#FAF9F7] p-4">
              <button
                type="button"
                onClick={() => setRejectOrderTarget(activeAlertOrder)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#D92B3A] bg-white px-4 py-3 text-sm font-bold text-[#D92B3A] hover:bg-[#FEF2F2] cursor-pointer"
              >
                <XCircle className="h-4 w-4" />
                Reject Order
              </button>
              <button
                type="button"
                onClick={() => {
                  updateOrderStatus(activeAlertOrder.id, 'confirmed');
                  setTab('orders');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white hover:bg-[#166534] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                Accept Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Order Confirmation Modal (no window.confirm) */}
      {rejectOrderTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#141210]">
              Reject order {rejectOrderTarget.orderNumber}?
            </h3>
            <p className="text-xs leading-relaxed text-[#6B655E]">
              This will cancel {rejectOrderTarget.customerName}&apos;s order (₹{rejectOrderTarget.totalAmount}) and stop the alert ringtone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectOrderTarget(null)}
                className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={() => {
                  updateOrderStatus(rejectOrderTarget.id, 'cancelled');
                  setRejectOrderTarget(null);
                }}
                className="rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Yes, Reject Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Category Modal (no window.confirm) */}
      {confirmDeleteCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold">Delete &quot;{confirmDeleteCat}&quot;?</h3>
            <p className="text-xs leading-relaxed text-[#6B655E]">
              This will delete the category and all items inside it permanently.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteCat(null)}
                className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  deleteMenuCategory(partnerRestaurant.id, confirmDeleteCat);
                  if (selectedCategory === confirmDeleteCat) setSelectedCategory('ALL');
                  setConfirmDeleteCat(null);
                }}
                className="rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Delete category
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Menu Importer Modal (PDF / CSV / Quick Paste -> Editable Review Table) */}
      {bulkModalOpen && partnerRestaurant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#E6E2DC] px-5 py-4">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#141210]">
                  <FileSpreadsheet className="h-5 w-5 text-[#15803D]" />
                  Bulk Menu Import (PDF / CSV / Paste)
                </h3>
                <p className="mt-0.5 text-xs text-[#6B655E]">
                  Upload your menu PDF or CSV. Dishes auto-sort into categories — then edit names, descriptions, prices &amp; add-ons before importing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="rounded-lg p-1.5 text-[#6B655E] hover:bg-[#F8F7F4] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Upload Controls Row */}
              <div className="grid gap-3 md:grid-cols-3">
                <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#D92B3A]/40 bg-[#FEF2F2]/60 p-4 text-center cursor-pointer hover:bg-[#FEE2E2]/60 transition-colors">
                  {bulkLoading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#D92B3A]" />
                  ) : (
                    <FileText className="h-6 w-6 text-[#D92B3A]" />
                  )}
                  <span className="text-xs font-bold text-[#141210]">Upload Menu PDF</span>
                  <span className="text-[11px] text-[#6B655E]">Auto-detects categories &amp; prices</span>
                  <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={handleBulkPdfFile} />
                </label>

                <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#15803D]/40 bg-[#F0FDF4] p-4 text-center cursor-pointer hover:bg-[#DCFCE7] transition-colors">
                  <FileSpreadsheet className="h-6 w-6 text-[#15803D]" />
                  <span className="text-xs font-bold text-[#141210]">Upload CSV File</span>
                  <span className="text-[11px] text-[#6B655E]">Exact columns: Name, Price, Category...</span>
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleBulkCsvFile} />
                </label>

                <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#141210]">Default Category</label>
                    <input
                      type="text"
                      value={bulkDefaultCat}
                      onChange={(e) => setBulkDefaultCat(e.target.value)}
                      placeholder="e.g. Main Course"
                      className="mt-1 w-full rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#141210] hover:bg-[#F0ECE6] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Sample CSV
                  </button>
                </div>
              </div>

              {/* Quick Paste Box */}
              <div className="space-y-2 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#141210]">Or Paste Menu Text (works for scanned PDFs too)</p>
                  <button
                    type="button"
                    onClick={handleBulkParseText}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#141210] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2A2622] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Extract Items
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={bulkPasteText}
                  onChange={(e) => setBulkPasteText(e.target.value)}
                  placeholder={`STARTERS\nPaneer Tikka - 220\nChicken Lollipop - 240\nBIRYANI\nChicken Dum Biryani | 260 | Biryani | Slow-cooked basmati rice | Non-Veg | Extra Raita:30`}
                  className="w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-mono focus:border-[#D92B3A] focus:outline-none"
                />
              </div>

              {/* Fallback Image URL for rows without image */}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E6E2DC] bg-white px-3.5 py-2.5">
                <span className="text-[11px] font-semibold text-[#6B655E]">Default image for items without photo:</span>
                <input
                  type="url"
                  value={bulkDefaultImg}
                  onChange={(e) => setBulkDefaultImg(e.target.value)}
                  placeholder="https://..."
                  className="min-w-[200px] flex-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1 text-xs"
                />
              </div>

              {bulkError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#D92B3A]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#D92B3A]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bulkError}</span>
                </div>
              )}

              {bulkStatusMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-[#15803D]/30 bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-semibold text-[#15803D]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bulkStatusMsg}</span>
                </div>
              )}

              {/* Editable Review Table */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#141210]">
                    Review &amp; Edit Products ({bulkDrafts.length})
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={addBlankBulkDraft}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141210] hover:bg-[#F8F7F4] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Row
                    </button>
                    {bulkDrafts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setBulkDrafts([]); setBulkStatusMsg(''); }}
                        className="rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#D92B3A] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        Clear List
                      </button>
                    )}
                  </div>
                </div>

                {bulkDrafts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E6E2DC] bg-[#FAF9F7] px-4 py-8 text-center text-xs text-[#6B655E]">
                    Upload a Menu PDF / CSV or paste menu text above to preview and edit your products here.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {bulkDrafts.map((row, idx) => (
                      <div key={row.id} className="rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono font-bold text-[#6B655E]">#{idx + 1}</span>
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) => updateBulkDraft(row.id, { name: e.target.value })}
                            placeholder="Dish Name *"
                            className="min-w-[180px] flex-1 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={row.category}
                            onChange={(e) => updateBulkDraft(row.id, { category: e.target.value })}
                            placeholder="Category"
                            list="zhingat-bulk-cats"
                            className="w-36 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex items-center gap-1 rounded-lg border border-[#E6E2DC] bg-white px-2 py-1">
                            <span className="text-xs font-semibold text-[#6B655E]">₹</span>
                            <input
                              type="number"
                              min={1}
                              value={row.price}
                              onChange={(e) => updateBulkDraft(row.id, { price: Number(e.target.value) })}
                              className="w-16 text-xs font-mono font-bold focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => updateBulkDraft(row.id, { isVeg: !row.isVeg })}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer ${
                              row.isVeg
                                ? 'border-[#15803D]/40 bg-[#F0FDF4] text-[#15803D]'
                                : 'border-[#B91C1C]/40 bg-[#FEF2F2] text-[#B91C1C]'
                            }`}
                          >
                            <VegMark isVeg={row.isVeg} />
                            <span>{row.isVeg ? 'Veg' : 'Non-Veg'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBulkDraft(row.id)}
                            className="rounded-lg p-1.5 text-[#6B655E] hover:bg-white hover:text-[#D92B3A] cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid gap-2 md:grid-cols-3">
                          <input
                            type="text"
                            value={row.description}
                            onChange={(e) => updateBulkDraft(row.id, { description: e.target.value })}
                            placeholder="Description (e.g. Spicy gravy with butter)"
                            className="rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px]"
                          />
                          <input
                            type="text"
                            value={row.addonsText}
                            onChange={(e) => updateBulkDraft(row.id, { addonsText: e.target.value })}
                            placeholder="Add-ons (Extra Cheese:30, Raita:25)"
                            className="rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px]"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="url"
                              value={row.imageUrl.startsWith('data:') ? '' : row.imageUrl}
                              onChange={(e) => updateBulkDraft(row.id, { imageUrl: e.target.value })}
                              placeholder={row.imageUrl.startsWith('data:') ? 'Photo uploaded ✓' : 'Image URL (optional)'}
                              className="min-w-0 flex-1 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1.5 text-[11px]"
                            />
                            <label className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#141210] px-2 py-1.5 text-[10px] font-semibold text-white cursor-pointer">
                              <ImagePlus className="h-3 w-3" />
                              <span>Photo</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleBulkDraftImageUpload(e, row.id)}
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <datalist id="zhingat-bulk-cats">
                  {(partnerRestaurant.menuCategories || []).map((c) => (
                    <option key={c} value={c} />
                  ))}
                  <option value="Starters" />
                  <option value="Main Course" />
                  <option value="Biryani" />
                  <option value="Chinese" />
                  <option value="Breads" />
                  <option value="Beverages" />
                  <option value="Desserts" />
                </datalist>
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E2DC] bg-[#FAF9F7] px-5 py-3.5">
              <p className="text-[11px] text-[#6B655E]">
                New categories are created automatically when imported. Add-on format: <span className="font-mono">Name:Price, Name:Price</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="rounded-lg border border-[#E6E2DC] bg-white px-4 py-2 text-xs font-semibold text-[#141210] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkDrafts.length === 0}
                  onClick={handleBulkImportCommit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-5 py-2 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  Import {bulkDrafts.filter((d) => d.name.trim()).length} Dishes into Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Right-Side Role Permissions Slide-Over Drawer (Zomato Partner Style) */}
      {permDrawerRole && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={() => setPermDrawerRole(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-sm flex-col bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E6E2DC] px-5 py-4">
              <h3 className="font-display text-base font-bold text-[#141210]">
                {PARTNER_ROLE_LABELS[permDrawerRole]} permissions
              </h3>
              <button
                type="button"
                onClick={() => setPermDrawerRole(null)}
                className="rounded-lg p-1.5 text-[#6B655E] hover:bg-[#F8F7F4] cursor-pointer"
                aria-label="Close permissions"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 divide-y divide-[#F0ECE6] overflow-y-auto px-5 py-2">
              {PARTNER_ROLE_PERMISSIONS[permDrawerRole].map((perm) => (
                <div key={perm.title} className="py-3.5">
                  <p className="text-sm font-semibold text-[#141210]">{perm.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#6B655E]">{perm.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Team Member Modal (Mobile Number + Auto Role Permissions) */}
      {memberModalOpen && partnerRestaurant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSaveMember}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE6] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#141210]">
                  {editingMember ? 'Edit team member' : 'Invite new user by mobile number'}
                </h3>
                <p className="text-xs text-[#6B655E]">
                  Permissions are applied automatically based on the selected role.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMemberModalOpen(false)}
                className="rounded-lg p-1 text-[#6B655E] hover:bg-[#F8F7F4] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {memberError && (
              <div className="flex items-start gap-2 rounded-lg border border-[#D92B3A]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#D92B3A]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{memberError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141210]">Select Role *</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!caps.canAddManager}
                    onClick={() => setMemberRole('manager')}
                    className={`rounded-xl border-2 px-3 py-2.5 text-left transition-colors ${
                      !caps.canAddManager
                        ? 'border-[#E6E2DC] bg-[#F5F4F1] text-[#847D73] cursor-not-allowed'
                        : memberRole === 'manager'
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] cursor-pointer'
                        : 'border-[#E6E2DC] bg-white text-[#141210] cursor-pointer'
                    }`}
                  >
                    <p className="text-xs font-bold">Manager</p>
                    <p className="text-[10px] opacity-80">Orders, Menu, Insights &amp; Payouts</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberRole('staff')}
                    className={`rounded-xl border-2 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      memberRole === 'staff'
                        ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                        : 'border-[#E6E2DC] bg-white text-[#141210]'
                    }`}
                  >
                    <p className="text-xs font-bold">Staff</p>
                    <p className="text-[10px] opacity-80">Orders &amp; Stock toggle only</p>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141210]">Full Name *</label>
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="e.g. Sajid Khan"
                  className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm focus:border-[#D92B3A] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141210]">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={memberPhone}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMemberPhone(val);
                      if (!editingMember && !memberPassword) {
                        const d = val.replace(/\D/g, '');
                        if (d.length >= 10) setMemberPassword(d.slice(-4));
                      }
                    }}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono focus:border-[#D92B3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141210]">Login PIN / Password *</label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder="Min 4 chars (auto: last 4 digits)"
                    className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm font-mono focus:border-[#D92B3A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B655E]">Email address (optional)</label>
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="manager@restaurant.in"
                  className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2 text-sm focus:border-[#D92B3A] focus:outline-none"
                />
              </div>

              {/* Automatic Permissions Preview */}
              <div className="rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#141210]">
                  Automatic {PARTNER_ROLE_LABELS[memberRole]} Permissions ({PARTNER_ROLE_PERMISSIONS[memberRole].length})
                </p>
                <ul className="space-y-1.5 text-[11px] text-[#6B655E]">
                  {PARTNER_ROLE_PERMISSIONS[memberRole].map((perm) => (
                    <li key={perm.title} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                      <span>
                        <strong className="text-[#141210]">{perm.title}:</strong> {perm.description}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMemberModalOpen(false)}
                className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E40AF] cursor-pointer"
              >
                {editingMember ? 'Save changes' : `Add as ${PARTNER_ROLE_LABELS[memberRole]}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Remove Team Member Modal (no window.confirm) */}
      {confirmDeleteMember && partnerRestaurant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold">Remove {confirmDeleteMember.name}?</h3>
            <p className="text-xs leading-relaxed text-[#6B655E]">
              <strong>{confirmDeleteMember.phone}</strong> will lose {PARTNER_ROLE_LABELS[confirmDeleteMember.role]} access to {partnerRestaurant.name} immediately.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMember(null)}
                className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deletePartnerTeamMember(partnerRestaurant.id, confirmDeleteMember.id);
                  setConfirmDeleteMember(null);
                }}
                className="rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Remove user
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
