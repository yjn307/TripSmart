import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { initParse, Parse } from './parse';
import { unregisterPush } from './push';

type AuthUser = { id: string; email: string; displayName: string };

type AuthState = {
  ready: boolean;
  user: AuthUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateProfile: (p: { displayName?: string }) => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

function toUser(u: Parse.User | null | undefined): AuthUser | null {
  if (!u) return null;
  return { id: u.id!, email: u.get('email') || u.getUsername() || '', displayName: u.get('displayName') || '' };
}

function friendly(e: any): Error {
  const code = e?.code;
  if (code === 101) return new Error('Wrong email or password.');
  if (code === 202 || code === 203) return new Error('An account with that email already exists.');
  if (code === 125) return new Error('That email address looks invalid.');
  if (code === 100) return new Error('Can’t reach the server. Check your connection.');
  return new Error(e?.message || 'Something went wrong.');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    initParse();
    (async () => {
      try {
        const current = await Parse.User.currentAsync();
        if (current) {
          // Validate the stored session (it may have been revoked by an admin).
          try {
            await current.fetch();
            setUser(toUser(current));
          } catch {
            await Parse.User.logOut().catch(() => {});
          }
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const u = await Parse.User.logIn(email.trim().toLowerCase(), password);
      setUser(toUser(u));
    } catch (e) {
      throw friendly(e);
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    const addr = email.trim().toLowerCase();
    const u = new Parse.User();
    u.set('username', addr);
    u.set('email', addr);
    u.set('password', password);
    u.set('displayName', displayName.trim());
    try {
      await u.signUp();
      setUser(toUser(u));
    } catch (e) {
      throw friendly(e);
    }
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => {});
    await Parse.User.logOut().catch(() => {});
    setUser(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    try {
      await Parse.User.requestPasswordReset(email.trim().toLowerCase());
    } catch (e) {
      throw friendly(e);
    }
  }, []);

  const updateProfile = useCallback(async (p: { displayName?: string }) => {
    const u = await Parse.User.currentAsync();
    if (!u) return;
    if (p.displayName !== undefined) u.set('displayName', p.displayName.trim());
    try {
      await u.save();
      setUser(toUser(u));
    } catch (e) {
      throw friendly(e);
    }
  }, []);

  const value = useMemo(
    () => ({ ready, user, signIn, signUp, signOut, resetPassword, updateProfile }),
    [ready, user, signIn, signUp, signOut, resetPassword, updateProfile]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
