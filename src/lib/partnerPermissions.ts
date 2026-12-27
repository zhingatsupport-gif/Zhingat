import type { PartnerMemberRole } from '../types/zhingat';

export interface RolePermissionItem {
  title: string;
  description: string;
}

export const PARTNER_ROLE_LABELS: Record<PartnerMemberRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  staff: 'Staff',
};

export const PARTNER_ROLE_PERMISSIONS: Record<PartnerMemberRole, RolePermissionItem[]> = {
  owner: [
    {
      title: 'Manage orders',
      description: 'Accept order, mark order ready, print bill',
    },
    {
      title: 'Manage menu',
      description: 'Create, edit item details (names, photos, prices etc.), mark item out of stock',
    },
    {
      title: 'Manage outlet settings',
      description: 'Edit daily timings, toggle outlet status ON/OFF, bank & KYC change requests',
    },
    {
      title: 'Manage users',
      description: 'Add, edit, or remove owner, manager, and staff contact details',
    },
    {
      title: 'Manage customer complaints',
      description: 'View or take action on customer complaints',
    },
    {
      title: 'Request support',
      description: 'View and create support tickets for orders, menu, or payouts',
    },
    {
      title: 'View business insights',
      description: 'Track sales, rejection, and top dishes metrics in Reporting',
    },
    {
      title: 'Manage finances',
      description: 'View account statement, payouts, and settlement details',
    },
  ],
  manager: [
    {
      title: 'Manage orders',
      description: 'Accept order, mark order ready, print bill',
    },
    {
      title: 'Manage menu',
      description: 'Create, edit item details (names, photos, prices etc.), mark item out of stock',
    },
    {
      title: 'Manage outlet settings',
      description: 'Edit daily timings, toggle outlet status ON/OFF etc.',
    },
    {
      title: 'Manage users',
      description: 'Add, edit, or remove manager and staff contact details',
    },
    {
      title: 'Manage customer complaints',
      description: 'View or take action on customer complaints',
    },
    {
      title: 'Request support',
      description: 'View and create support tickets for orders, menu, etc.',
    },
    {
      title: 'View business insights',
      description: 'Track sales, rejection, and top dishes metrics in Reporting',
    },
    {
      title: 'Manage finances',
      description: 'View account statement, payouts, and settlement details',
    },
  ],
  staff: [
    {
      title: 'Manage orders',
      description: 'Accept order, mark order ready, print bill',
    },
    {
      title: 'Manage menu',
      description: 'Mark item out of stock only',
    },
    {
      title: 'Manage outlet settings',
      description: 'Toggle outlet status ON/OFF only',
    },
    {
      title: 'Manage users',
      description: 'Edit staff contact details only',
    },
    {
      title: 'Manage customer complaints',
      description: 'View or take action on customer complaints',
    },
    {
      title: 'Request support',
      description: 'View and create support tickets for orders, menu, etc.',
    },
  ],
};

export interface PartnerCapabilities {
  role: PartnerMemberRole;
  canManageOrders: boolean;
  canToggleMenuStock: boolean;
  canEditFullMenu: boolean;
  canToggleOutletOnline: boolean;
  canEditOutletSettings: boolean;
  canRequestBankKyc: boolean;
  canViewReporting: boolean;
  canViewPayouts: boolean;
  canManageComplaints: boolean;
  canRequestSupport: boolean;
  canAddManager: boolean;
  canAddStaff: boolean;
  canEditMember: (targetRole: PartnerMemberRole) => boolean;
  canDeleteMember: (targetRole: PartnerMemberRole) => boolean;
}

export function getPartnerCapabilities(role: PartnerMemberRole = 'owner'): PartnerCapabilities {
  const isOwner = role === 'owner';
  const isManager = role === 'manager';
  const isStaff = role === 'staff';

  return {
    role,
    canManageOrders: true,
    canToggleMenuStock: true,
    canEditFullMenu: isOwner || isManager,
    canToggleOutletOnline: true,
    canEditOutletSettings: isOwner || isManager,
    canRequestBankKyc: isOwner,
    canViewReporting: isOwner || isManager,
    canViewPayouts: isOwner || isManager,
    canManageComplaints: true,
    canRequestSupport: true,
    canAddManager: isOwner || isManager,
    canAddStaff: isOwner || isManager || isStaff,
    canEditMember: (targetRole) => {
      if (isOwner) return true;
      if (isManager) return targetRole === 'manager' || targetRole === 'staff';
      return targetRole === 'staff';
    },
    canDeleteMember: (targetRole) => {
      if (targetRole === 'owner') return false;
      if (isOwner) return true;
      if (isManager) return targetRole === 'manager' || targetRole === 'staff';
      return false;
    },
  };
}

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(2);
  return digits;
}
