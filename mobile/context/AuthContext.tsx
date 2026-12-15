import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAnonymous: boolean;
  authReady: boolean;
  refreshSession: () => Promise<User | null>;
  signOutToAnonymous: () => Promise<void>;
  createAnonClaimToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  isAnonymous: true,
  authReady: false,
  refreshSession: async () => null,
  signOutToAnonymous: async () => {},
  createAnonClaimToken: async () => null,
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const ensureSession = useCallback(async (): Promise<Session | null> => {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.warn('Auth getSession error:', error.message);
    }
    if (data.session) {
      setSession(data.session);
      return data.session;
    }

    const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
    if (anonError) {
      console.warn('Anon auth error:', anonError.message);
      setSession(null);
      return null;
    }
    setSession(anonData.session);
    return anonData.session;
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        await ensureSession();
      } finally {
        if (mounted) {
          setAuthReady(true);
        }
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [ensureSession]);

  const refreshSession = useCallback(async () => {
    const active = await ensureSession();
    return active?.user ?? null;
  }, [ensureSession]);

  const signOutToAnonymous = useCallback(async () => {
    await supabase.auth.signOut();
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      console.warn('Failed to assign anonymous session after logout:', error.message);
      setSession(null);
      return;
    }
    setSession(data.session);
  }, []);

  /**
   * Issues a short-lived single-use claim token tied to the current anonymous user.
   * This proves ownership of the anonymous session when linking reports after login.
   */
  const createAnonClaimToken = useCallback(async (): Promise<string | null> => {
    const currentUser = session?.user;
    if (!currentUser?.is_anonymous) {
      return null;
    }

    const { data, error } = await supabase
      .from('anon_claim_tokens')
      .insert({ anon_user_id: currentUser.id })
      .select('token')
      .single();

    if (error) {
      console.warn('Claim token creation skipped/failed:', error.message);
      return null;
    }
    return data?.token ?? null;
  }, [session]);

  const user = session?.user ?? null;
  const isAnonymous = !user || Boolean(user.is_anonymous);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAnonymous,
        authReady,
        refreshSession,
        signOutToAnonymous,
        createAnonClaimToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
