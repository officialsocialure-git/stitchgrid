export type Membership = {
  organizationId: string;
  role: 'BUYER' | 'SUPPLIER' | 'ADMIN' | string;
  organization?: { id?: string; name?: string };
};

export type AuthUser = {
  id: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
};

export type AuthResponse = {
  accessToken: string;
  user: AuthUser;
  activeMembership: Membership | null;
  memberships: Membership[];
  requiresOnboarding?: boolean;
  message?: string;
};

export type SignupPayload = {
  fullName: string;
  organizationName: string;
  accountType: 'BUYER' | 'SUPPLIER' | 'BOTH';
  email: string;
  phone: string;
  password: string;
  gstNumber?: string;
  establishmentYear?: number;
  factoryLocation?: string;
  serviceableRegions?: string;
  categories?: string[];
  capabilities?: string[];
  keyProcesses?: string[];
  monthlyCapacity?: string;
  moq?: string;
  fabricMoq?: string;
};
