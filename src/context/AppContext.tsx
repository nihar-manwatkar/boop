import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { UserProfile, Match, ChatMessage, Filters, DogProfile } from '../types';
import * as api from '../lib/api';

interface AppState {
  isLoggedIn: boolean;
  userId: string | null;
  user: UserProfile;
  matches: Match[];
  chats: Record<string, ChatMessage[]>;
  filters: Filters;
  swipedIds: string[];
  syncError: string | null;
  login: (email: string) => Promise<UserProfile>;
  signup: (email: string, name: string) => Promise<UserProfile>;
  logout: () => void;
  updateUser: (user: Partial<UserProfile>) => Promise<void>;
  skipSetup: () => Promise<void>;
  setFilters: (filters: Filters) => void;
  swipeDog: (dog: DogProfile, liked: boolean) => Promise<boolean>;
  sendMessage: (matchId: string, text: string) => Promise<void>;
}

const defaultUser: UserProfile = {
  dog: {},
  owner: {},
  setupComplete: false,
};

const defaultFilters: Filters = {
  maxDistanceKm: 10,
  purposes: [],
};

const AppContext = createContext<AppState | null>(null);

const STORAGE_KEY = 'boop-state';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return null;
}

function saveState(
  state: Partial<{
    isLoggedIn: boolean;
    userId: string | null;
    user: UserProfile;
    matches: Match[];
    chats: Record<string, ChatMessage[]>;
    filters: Filters;
    swipedIds: string[];
  }>,
) {
  const existing = loadState() || {};
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...existing, ...state }));
}

function toLocalUser(apiUser: api.ApiUser): UserProfile {
  return {
    dog: apiUser.dog || {},
    owner: apiUser.owner || {},
    setupComplete: Boolean(apiUser.setupComplete),
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const saved = loadState();

  const [isLoggedIn, setIsLoggedIn] = useState(saved?.isLoggedIn ?? false);
  const [userId, setUserId] = useState<string | null>(saved?.userId ?? null);
  const [user, setUser] = useState<UserProfile>(saved?.user ?? defaultUser);
  const [matches, setMatches] = useState<Match[]>(saved?.matches ?? []);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>(saved?.chats ?? {});
  const [filters, setFiltersState] = useState<Filters>(saved?.filters ?? defaultFilters);
  const [swipedIds, setSwipedIds] = useState<string[]>(saved?.swipedIds ?? []);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    saveState({ isLoggedIn, userId, user, matches, chats, filters, swipedIds });
  }, [isLoggedIn, userId, user, matches, chats, filters, swipedIds]);

  useEffect(() => {
    if (!isLoggedIn || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const state = await api.fetchUserState(userId);
        if (cancelled) return;
        setMatches(state.matches);
        setChats(state.chats);
        setSwipedIds(state.swipedIds);
        setSyncError(null);
      } catch (error) {
        if (!cancelled) {
          setSyncError(error instanceof Error ? error.message : 'Could not sync account');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, userId]);

  const login = async (email: string) => {
    const { user: apiUser } = await api.login(email || 'demo@boop.app');
    const localUser = toLocalUser(apiUser);
    setIsLoggedIn(true);
    setUserId(apiUser.id);
    setUser(localUser);
    setSyncError(null);
    return localUser;
  };

  const signup = async (email: string, name: string) => {
    const { user: apiUser } = await api.signup(email || 'demo@boop.app', name || 'Pet Parent');
    const localUser = toLocalUser(apiUser);
    setIsLoggedIn(true);
    setUserId(apiUser.id);
    setUser(localUser);
    setMatches([]);
    setChats({});
    setSwipedIds([]);
    setSyncError(null);
    return localUser;
  };

  const logout = () => {
    setIsLoggedIn(false);
    setUserId(null);
    setUser(defaultUser);
    setMatches([]);
    setChats({});
    setSwipedIds([]);
    setSyncError(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const updateUser = async (partial: Partial<UserProfile>) => {
    const next = {
      ...user,
      ...partial,
      dog: { ...user.dog, ...partial.dog },
      owner: { ...user.owner, ...partial.owner },
      setupComplete: true,
    };
    setUser(next);
    if (!userId) return;
    try {
      const { user: apiUser } = await api.updateUser(userId, next);
      setUser(toLocalUser(apiUser));
      setSyncError(null);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Could not save profile');
    }
  };

  const skipSetup = async () => {
    const next = { ...user, setupComplete: true };
    setUser(next);
    if (!userId) return;
    try {
      await api.updateUser(userId, next);
      setSyncError(null);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Could not skip setup');
    }
  };

  const setFilters = (f: Filters) => setFiltersState(f);

  const swipeDog = async (dog: DogProfile, liked: boolean): Promise<boolean> => {
    setSwipedIds((ids) => [...ids, dog.id]);
    if (!userId) return false;

    try {
      const result = await api.recordSwipe(userId, dog, liked);
      if (result.isMatch && result.match) {
        setMatches((m) => [...m, result.match!]);
        if (result.welcomeMessage) {
          setChats((c) => ({
            ...c,
            [result.match!.id]: [result.welcomeMessage!],
          }));
        }
      }
      setSyncError(null);
      return Boolean(result.isMatch);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Could not record swipe');
      return false;
    }
  };

  const sendMessage = async (matchId: string, text: string) => {
    const optimistic: ChatMessage = {
      id: `local-${Date.now()}`,
      matchId,
      sender: 'me',
      text,
      timestamp: new Date().toISOString(),
    };
    setChats((c) => ({ ...c, [matchId]: [...(c[matchId] || []), optimistic] }));

    if (!userId) return;
    try {
      const result = await api.sendMatchMessage(matchId, userId, text);
      setChats((c) => {
        const withoutOptimistic = (c[matchId] || []).filter((m) => m.id !== optimistic.id);
        return {
          ...c,
          [matchId]: [...withoutOptimistic, result.message, result.reply],
        };
      });
      setSyncError(null);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Could not send message');
    }
  };

  return (
    <AppContext.Provider
      value={{
        isLoggedIn,
        userId,
        user,
        matches,
        chats,
        filters,
        swipedIds,
        syncError,
        login,
        signup,
        logout,
        updateUser,
        skipSetup,
        setFilters,
        swipeDog,
        sendMessage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
