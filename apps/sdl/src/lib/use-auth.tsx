"use client";

import { MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase-client';
import type { User } from '@supabase/supabase-js';

export interface AuthUser {
  id: string;
  auth_uid: string;
  username: string;
  avatarUrl: string | null;
  isEditor: boolean;
  isAdmin: boolean;
  governorate: string | null;
  bio?: string | null;
  socials?: Record<string, string | null>;
  disable_bg_pattern?: boolean;
  staffRoles?: string[];
  permissions: string[];
}

const AUTH_STORAGE_KEY = 'sdl-auth-snapshot';

type AuthSnapshot = {
  user: AuthUser | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  clearAuth: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSnapshot(): AuthSnapshot | null {
  if (typeof window === 'undefined') return null;

  try {
    const stored = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return null;
    return JSON.parse(stored) as AuthSnapshot;
  } catch {
    return null;
  }
}

function storeSnapshot(snapshot: AuthSnapshot) {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    return;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
    storeSnapshot({ user: nextUser });
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      applyUser(res.ok && data.user ? (data.user as AuthUser) : null);
    } catch {
      applyUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyUser]);

  useEffect(() => {
    const storedSnapshot = readStoredSnapshot();
    if (storedSnapshot) {
      setUser(storedSnapshot.user);
      setLoading(false);
    } else {
      void refreshAuth();
    }

    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'INITIAL_SESSION') return;
      void refreshAuth();
    });

    const handleAuthChanged = () => {
      void refreshAuth();
    };

    window.addEventListener('auth-changed', handleAuthChanged);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener('auth-changed', handleAuthChanged);
    };
  }, [refreshAuth]);

  const clearAuth = useCallback(() => {
    applyUser(null);
    setLoading(false);
  }, [applyUser]);

  const value = useMemo(
    () => ({ user, loading, refreshAuth, clearAuth }),
    [user, loading, refreshAuth, clearAuth]
  );

  return <AuthContext.Provider value={value}><MotionConfig reducedMotion="user">{children}</MotionConfig></AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function useAuthUser(): User | null {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user: u } }) => setUser(u));
  }, []);

  return user;
}
