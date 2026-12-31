"use client";

import { MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase-client';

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

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  clearAuth: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((nextUser: AuthUser | null) => {
    document.body.classList.toggle('no-bg-pattern', !!nextUser?.disable_bg_pattern);
    setUser(nextUser);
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
    void refreshAuth();
    const url = new URL(window.location.href);
    const error = url.searchParams.get('auth');
    if (error === 'join-guild' || error === 'unavailable') {
      url.searchParams.delete('auth');
      window.history.replaceState(window.history.state, '', url);
      window.alert(error === 'join-guild' ? 'Join the GD Syria Discord server and finish membership screening before signing in.' : 'Could not verify your Discord membership. Please try again.');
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
