import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { fetchCurrentUserRole } from '../lib/reportsApi';
import type { UserRole } from '../lib/domain';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAnonymous: boolean;
  role: UserRole;
  authReady: boolean;
  ensureAnonOrUser: (
    captchaToken?: string
  ) => Promise<{ user: User | null; session: Session | null }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  isAnonymous: true,
  role: 'citizen',
  authReady: false,
  ensureAnonOrUser: async () => ({ user: null, session: null }),
  signIn: async () => {},
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>('citizen');
  const [authReady, setAuthReady] = useState(false);

  const syncRole = useCallback(async (nextSession: Session | null) => {
    const u = nextSession?.user;
    if (!u || u.is_anonymous) {
      setRole('citizen');
      return;
    }
    const fetched = await fetchCurrentUserRole(u.id);
    setRole(fetched);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(data.session);
        await syncRole(data.session);
      } finally {
        if (mounted) setAuthReady(true);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      void syncRole(nextSession);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [syncRole]);

  const ensureAnonOrUser = useCallback(async (captchaToken?: string) => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      setSession(data.session);
      return { user: data.session.user, session: data.session };
    }
    const { data: anonData, error } = await supabase.auth.signInAnonymously(
      captchaToken ? { options: { captchaToken } } : undefined
    );
    if (error) throw new Error('Nije moguće pokrenuti anonimnu sesiju: ' + error.message);
    setSession(anonData.session);
    return { user: anonData.user, session: anonData.session };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setSession(data.session);
      await syncRole(data.session);
    },
    [syncRole]
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setRole('citizen');
  }, []);

  const user = session?.user ?? null;
  const isAnonymous = !user || Boolean(user.is_anonymous);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAnonymous,
        role,
        authReady,
        ensureAnonOrUser,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
