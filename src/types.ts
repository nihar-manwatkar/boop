export type MeetPurpose =
  | 'playdate'
  | 'park-buddy'
  | 'breed-social'
  | 'owner-hangout'
  | 'training'
  | 'puppy-social';

export type SwipeAction = 'pass' | 'like' | 'superlike' | 'save';
export type TrainingLevel = 'not-started' | 'puppy-basics' | 'leash-manners' | 'good-recall' | 'advanced';
export type OnboardingStep = 'pet' | 'parent' | 'prefs' | 'done';
export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'banned';

export interface OwnerProfile {
  name: string;
  age: number;
  bio: string;
  photos: string[];
  neighborhood: string;
  gender?: string;
  interests?: string[];
}

export interface DogProfile {
  id: string;
  name: string;
  breed: string;
  age: number;
  size: 'small' | 'medium' | 'large';
  energy: 'chill' | 'moderate' | 'high';
  trainingLevel?: TrainingLevel;
  bio: string;
  photos: string[];
  traits: string[];
  purposes: MeetPurpose[];
  distanceKm: number;
  owner: OwnerProfile;
  ownerId?: string;
  isSeed?: boolean;
}

export interface UserProfile {
  id?: string;
  phone?: string;
  email?: string;
  role?: UserRole;
  status?: UserStatus;
  dog: Partial<DogProfile>;
  owner: Partial<OwnerProfile>;
  setupComplete: boolean;
  onboardingStep?: OnboardingStep;
  notificationsEnabled?: boolean;
}

export interface Match {
  id: string;
  dog: DogProfile;
  matchedAt: string;
  isSeed?: boolean;
  otherUserId?: string;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  sender: 'me' | 'them';
  text: string;
  timestamp: string;
}

export interface Filters {
  maxDistanceKm: number;
  purposes: MeetPurpose[];
  minPetAge?: number;
  maxPetAge?: number;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  readAt?: string | null;
  createdAt: string;
}

export interface ReportRow {
  id: string;
  reporterId: string;
  reportedId: string;
  reason: string;
  details?: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface DeletedAccountRow {
  id: string;
  userId: string;
  phone: string | null;
  email: string | null;
  parentName?: string | null;
  petName?: string | null;
  reason: string;
  details?: string | null;
  deletedAt: string;
}

export interface AdminUserRow {
  id: string;
  phone: string | null;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  neighborhood: string | null;
  city: string;
  onboardingStep: OnboardingStep;
  createdAt: string;
  petName?: string;
  parentName?: string;
}

/** Staff admin credentials — separate from parent app users. */
export interface AdminStaffRow {
  id: string;
  phone: string;
  name: string | null;
  createdAt: string;
  isPrimary?: boolean;
  hasPassword: boolean;
}

export interface AdminNeighborhoodStat {
  name: string;
  count: number;
}

export interface AdminDailyPoint {
  date: string;
  signups: number;
  matches: number;
  messages: number;
  swipes: number;
  activeUsers: number;
}

export interface AdminFunnelStats {
  otpRequested: number;
  otpVerified: number;
  onboardingPet: number;
  onboardingParent: number;
  onboardingPrefs: number;
  swipeLike: number;
  matchCreated: number;
  chatSent: number;
}

export interface AdminStats {
  generatedAt: string;
  healthScore: number;
  healthLabel: 'Strong' | 'Stable' | 'Watch' | 'Critical';

  users: number;
  activeUsers: number;
  suspendedUsers: number;
  bannedUsers: number;
  newUsers7d: number;
  newUsers30d: number;

  onboarding: Record<OnboardingStep, number>;
  onboardingCompletionRate: number;

  matches: number;
  matches7d: number;
  realMatches: number;
  seedMatches: number;
  messages: number;
  messages7d: number;
  matchesWithChat: number;
  chatActivationRate: number;
  avgMessagesPerMatch: number;

  swipes: number;
  likes: number;
  passes: number;
  superlikes: number;
  saves: number;
  likeToMatchRate: number;

  openReports: number;
  resolvedReports: number;
  dismissedReports: number;
  blocks: number;
  reportRatePer1k: number;

  pets: number;
  neighborhoods: AdminNeighborhoodStat[];

  dau7d: number;
  events7d: number;
  funnel7d: AdminFunnelStats;
  daily: AdminDailyPoint[];
}
