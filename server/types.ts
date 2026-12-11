import type {
  MeetPurpose,
  OnboardingStep,
  SwipeAction,
  TrainingLevel,
  UserRole,
  UserStatus,
} from '../src/types.ts';

export interface StoredPet {
  id: string;
  name: string;
  breed: string;
  age: number;
  size: 'small' | 'medium' | 'large';
  energy: 'chill' | 'moderate' | 'high';
  trainingLevel?: TrainingLevel;
  bio: string;
  traits: string[];
  purposes: MeetPurpose[];
  photos: string[];
}

export interface StoredParent {
  name: string;
  age: number;
  gender?: string;
  interests: string[];
  bio: string;
  photo?: string;
}

export interface StoredUser {
  id: string;
  phone: string;
  email?: string;
  role: UserRole;
  status: UserStatus;
  city: string;
  neighborhood?: string;
  latitude?: number;
  longitude?: number;
  onboardingStep: OnboardingStep;
  notificationsEnabled: boolean;
  isVerified: boolean;
  isTestCohort?: boolean;
  cohortDistanceKm?: number;
  createdAt: string;
  pet?: StoredPet;
  parent?: StoredParent;
  prefs?: {
    maxDistanceKm: number;
    purposes: MeetPurpose[];
    minPetAge?: number;
    maxPetAge?: number;
  };
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredOtp {
  phone: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  createdAt: string;
}

export interface StoredSwipe {
  swiperId: string;
  targetPetId: string;
  targetUserId?: string;
  action: SwipeAction;
  createdAt: string;
}

export interface StoredMatch {
  id: string;
  userA: string;
  userB: string;
  createdAt: string;
  unmatched: boolean;
  cohortChat: boolean;
}

export interface StoredMessage {
  id: string;
  matchId: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export interface StoredNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}

export interface StoredReport {
  id: string;
  reporterId: string;
  reportedId: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface StoredBlock {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export interface StoredEvent {
  eventName: string;
  userId?: string;
  properties?: Record<string, unknown>;
  createdAt: string;
}

export interface RateBucket {
  key: string;
  count: number;
  resetAt: string;
}

export interface AlphaState {
  users: Record<string, StoredUser>;
  sessions: StoredSession[];
  otps: StoredOtp[];
  swipes: StoredSwipe[];
  matches: StoredMatch[];
  messages: StoredMessage[];
  notifications: StoredNotification[];
  reports: StoredReport[];
  blocks: StoredBlock[];
  events: StoredEvent[];
  rates: RateBucket[];
  adminPasswordHash: string | null;
  adminClaimedAt: string | null;
}

export interface StoredPhoto {
  id: string;
  ownerId: string;
  contentType: string;
  bytes: Buffer;
}
