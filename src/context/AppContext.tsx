import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, isDemoMode } from '../lib/api';
import { supabase } from '../lib/supabase';
import type {
  AppNotification,
  ChatMessage,
  DogProfile,
  Filters,
  Match,
  MeetPurpose,
  SwipeAction,
  TrainingLevel,
  UserProfile,
} from '../types';

interface AppState {
  ready: boolean;
  isLoggedIn: boolean;
  isDemoMode: boolean;
  user: UserProfile;
  matches: Match[];
  notifications: AppNotification[];
  filters: Filters;
  feed: DogProfile[];
  feedLoading: boolean;
  error: string | null;
  requestOtp: (email: string) => Promise<{ demoCode?: string }>;
  verifyOtp: (email: string, code: string) => Promise<UserProfile>;
  loginAdmin: (phone: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshMatches: () => Promise<void>;
  refreshFeed: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  savePet: (data: {
    name: string;
    breed: string;
    age: number;
    size: DogProfile['size'];
    energy: DogProfile['energy'];
    trainingLevel: TrainingLevel;
    bio: string;
    traits: string[];
    purposes: MeetPurpose[];
    photos: string[];
  }) => Promise<void>;
  saveParent: (data: {
    name: string;
    age: number;
    gender?: string;
    interests: string[];
    bio: string;
    photo?: string;
    neighborhood: string;
    latitude?: number;
    longitude?: number;
  }) => Promise<void>;
  savePrefs: (prefs: Filters & { notificationsEnabled?: boolean }) => Promise<void>;
  setFilters: (filters: Filters) => Promise<void>;
  swipeDog: (dog: DogProfile, action: SwipeAction) => Promise<{ isMatch: boolean; match?: Match }>;
  getMessages: (matchId: string, isSeed?: boolean) => Promise<ChatMessage[]>;
  sendMessage: (matchId: string, text: string, isSeed?: boolean) => Promise<void>;
  reportUser: (reportedId: string, reason: string, details?: string, matchId?: string) => Promise<void>;
  blockUser: (blockedId: string) => Promise<void>;
  unmatch: (matchId: string, isSeed?: boolean) => Promise<void>;
  markNotificationsRead: () => Promise<void>;
  uploadPhoto: (file: File) => Promise<string>;
  track: (event: string, props?: Record<string, unknown>) => Promise<void>;
  clearError: () => void;
}

const defaultUser: UserProfile = {
  dog: {},
  owner: {},
  setupComplete: false,
  onboardingStep: 'pet',
};

const defaultFilters: Filters = {
  maxDistanceKm: 10,
  purposes: [],
};

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserProfile>(defaultUser);
  const [matches, setMatches] = useState<Match[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [filters, setFiltersState] = useState<Filters>(defaultFilters);
  const [feed, setFeed] = useState<DogProfile[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLoggedIn = Boolean(user.id);

  const refreshUser = useCallback(async () => {
    const current = await api.getCurrentUser();
    if (current) {
      setUser(current);
      const f = await api.getFilters();
      setFiltersState(f);
    } else {
      setUser(defaultUser);
    }
  }, []);

  const refreshMatches = useCallback(async () => {
    if (!(await api.getCurrentUser())) return;
    const m = await api.getMatches();
    setMatches(m);
  }, []);

  const refreshFeed = useCallback(async () => {
    const current = await api.getCurrentUser();
    if (!current?.setupComplete) {
      setFeed([]);
      return;
    }
    setFeedLoading(true);
    try {
      const dogs = await api.getFeed();
      setFeed(dogs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load feed');
    } finally {
      setFeedLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!(await api.getCurrentUser())) return;
    try {
      const n = await api.getNotifications();
      setNotifications(n);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await refreshUser();
        const current = await api.getCurrentUser();
        if (current?.setupComplete) {
          await Promise.all([refreshMatches(), refreshFeed(), refreshNotifications()]);
        }
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : 'Could not load your account. Check your connection and try again.');
      } finally {
        setReady(true);
      }
    })();

    const poll = window.setInterval(() => {
      void refreshMatches().catch(() => undefined);
      void refreshNotifications().catch(() => undefined);
    }, 12000);
    if (supabase) {
      const { data: sub } = supabase.auth.onAuthStateChange(async () => {
        await refreshUser();
      });
      return () => {
        window.clearInterval(poll);
        sub.subscription.unsubscribe();
      };
    }
    return () => window.clearInterval(poll);
  }, [refreshUser, refreshMatches, refreshFeed, refreshNotifications]);

  const requestOtp = async (email: string) => {
    setError(null);
    try {
      const res = await api.requestOtp(email);
      return { demoCode: 'demoCode' in res ? res.demoCode : undefined };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to send OTP';
      setError(msg);
      throw e;
    }
  };

  const verifyOtp = async (email: string, code: string) => {
    setError(null);
    try {
      const profile = await api.verifyOtp(email, code);
      setUser(profile);
      const f = await api.getFilters();
      setFiltersState(f);
      if (profile.setupComplete) {
        await Promise.all([refreshMatches(), refreshFeed(), refreshNotifications()]);
      }
      return profile;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Invalid OTP';
      setError(msg);
      throw e;
    }
  };

  const loginAdmin = async (phone: string, password: string) => {
    setError(null);
    const profile = await api.loginAdmin(phone, password);
    setUser(profile);
    return profile;
  };

  const logout = async () => {
    await api.logout();
    setUser(defaultUser);
    setMatches([]);
    setFeed([]);
    setNotifications([]);
  };

  const savePet = async (data: Parameters<AppState['savePet']>[0]) => {
    const profile = await api.savePet(data);
    setUser(profile);
  };

  const saveParent = async (data: Parameters<AppState['saveParent']>[0]) => {
    const profile = await api.saveParent(data);
    setUser(profile);
  };

  const savePrefs = async (prefs: Filters & { notificationsEnabled?: boolean }) => {
    const profile = await api.savePrefs(prefs);
    setUser(profile);
    setFiltersState({
      maxDistanceKm: prefs.maxDistanceKm,
      purposes: prefs.purposes,
      minPetAge: prefs.minPetAge,
      maxPetAge: prefs.maxPetAge,
    });
    await refreshFeed();
  };

  const setFilters = async (f: Filters) => {
    setFiltersState(f);
    await api.setFilters(f);
    await refreshFeed();
  };

  const swipeDog = async (dog: DogProfile, action: SwipeAction) => {
    setFeed((prev) => prev.filter((d) => d.id !== dog.id));
    try {
      const result = await api.swipe(dog, action);
      if (result.isMatch && result.match) {
        setMatches((m) => [result.match!, ...m.filter((item) => item.id !== result.match!.id)]);
        await refreshNotifications();
      }
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that swipe. Try again.');
      await refreshFeed();
      throw e;
    }
  };

  const getMessages = async (matchId: string, isSeed?: boolean) => {
    return api.getMessages(matchId, isSeed);
  };

  const sendMessage = async (matchId: string, text: string, isSeed?: boolean) => {
    await api.sendMessage(matchId, text, isSeed);
  };

  const reportUser = async (reportedId: string, reason: string, details?: string, matchId?: string) => {
    await api.report(reportedId, reason, details, matchId);
  };

  const blockUser = async (blockedId: string) => {
    await api.block(blockedId);
    await refreshMatches();
    await refreshFeed();
  };

  const unmatch = async (matchId: string, isSeed?: boolean) => {
    await api.unmatch(matchId, isSeed);
    setMatches((m) => m.filter((x) => x.id !== matchId));
  };

  const markNotificationsRead = async () => {
    await api.markNotificationsRead();
    await refreshNotifications();
  };

  const value = useMemo<AppState>(
    () => ({
      ready,
      isLoggedIn,
      isDemoMode,
      user,
      matches,
      notifications,
      filters,
      feed,
      feedLoading,
      error,
      requestOtp,
      verifyOtp,
      loginAdmin,
      logout,
      refreshUser,
      refreshMatches,
      refreshFeed,
      refreshNotifications,
      savePet,
      saveParent,
      savePrefs,
      setFilters,
      swipeDog,
      getMessages,
      sendMessage,
      reportUser,
      blockUser,
      unmatch,
      markNotificationsRead,
      uploadPhoto: (file) => api.uploadPhoto(file),
      track: (event, props) => api.track(event, props),
      clearError: () => setError(null),
    }),
    [
      ready,
      isLoggedIn,
      user,
      matches,
      notifications,
      filters,
      feed,
      feedLoading,
      error,
      refreshUser,
      refreshMatches,
      refreshFeed,
      refreshNotifications,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
