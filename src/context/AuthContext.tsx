import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  requireAuth,
  requireDb,
  isTransientFirestoreOfflineError,
} from '../lib/firebase';
import { formatFirebaseAuthError } from '../lib/authErrors';

export const DEMO_STAFF_ACCOUNTS: { email: string; label: string }[] = [];
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import type { UserProfile, UserRole } from '../types/models';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  providerWarning: string | null;
  connectionError: string | null;
  unassignedUid: string | null;
  clearProviderWarning: () => void;
  retryProfileLoad: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<UserProfile | null>;
  signInWithGoogle: () => Promise<UserProfile | null>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  ensureAnonymousCustomer: () => Promise<User | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function getDocWithOfflineRetry(userRef: ReturnType<typeof doc>) {
  const delays = [500, 1200];
  let lastError: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      return await getDoc(userRef);
    } catch (err) {
      lastError = err;
      if (!isTransientFirestoreOfflineError(err) || attempt === delays.length) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
  throw lastError;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [providerWarning, setProviderWarning] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [unassignedUid, setUnassignedUid] = useState<string | null>(null);
  const inFlightProfileLoads = useRef<Map<string, Promise<UserProfile | null>>>(new Map());
  const inFlightAnonAuth = useRef<Promise<User | null> | null>(null);

  const loadUserProfile = useCallback(async (user: User): Promise<UserProfile | null> => {
    if (user.isAnonymous) {
      setProfile(null);
      setUnassignedUid(null);
      return null;
    }

    const existingPromise = inFlightProfileLoads.current.get(user.uid);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async (): Promise<UserProfile | null> => {
      setConnectionError(null);
      setUnassignedUid(null);
      const userRef = doc(requireDb(), 'users', user.uid);
      let snap;
      try {
        snap = await getDocWithOfflineRetry(userRef);
      } catch (err) {
        if (isTransientFirestoreOfflineError(err)) {
          setConnectionError(
            'Unable to reach Cloud Firestore right now. Check your network connection and try again.'
          );
        }
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        setProfile(null);
        return null;
      }

      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        if (data.emailVerified !== user.emailVerified) {
          updateDoc(userRef, {
            emailVerified: user.emailVerified,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
        setProfile({ ...data, emailVerified: user.emailVerified });
        return { ...data, emailVerified: user.emailVerified };
      }

      setProfile(null);
      setUnassignedUid(user.uid);
      return null;
    })();

    inFlightProfileLoads.current.set(user.uid, promise);
    try {
      return await promise;
    } finally {
      inFlightProfileLoads.current.delete(user.uid);
    }
  }, []);

  useEffect(() => {
    if (!auth) {
      setFirebaseUser(null);
      setProfile(null);
      setConnectionError('Firebase Authentication could not be initialized. Check the Firebase environment configuration.');
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && !user.isAnonymous) {
        try {
          await loadUserProfile(user);
        } catch {
          setProfile(null);
        }
      } else {
        setProfile(null);
        setConnectionError(null);
        setUnassignedUid(null);
      }
      setLoading(false);
    }, (error) => {
      console.error('[OrderWala] Auth state listener failed:', error);
      setFirebaseUser(null);
      setProfile(null);
      setConnectionError('Firebase Authentication could not restore the session. Check Firebase configuration and network access.');
      setLoading(false);
    });

    return () => unsub();
  }, [loadUserProfile]);

  const retryProfileLoad = useCallback(async (): Promise<void> => {
    const currentUser = requireAuth().currentUser;
    if (!currentUser || currentUser.isAnonymous) return;
    setLoading(true);
    try {
      await loadUserProfile(currentUser);
    } catch {
      // connectionError already recorded in loadUserProfile
    } finally {
      setLoading(false);
    }
  }, [loadUserProfile]);

  const mapAuthError = (err: unknown): never => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      const msg =
        'This sign-in provider is not enabled yet in Firebase Authentication. Enable Email/Password and Anonymous sign-in in the Firebase Console under Authentication -> Sign-in method.';
      setProviderWarning(msg);
      throw new Error(msg);
    }
    throw err instanceof Error ? err : new Error('Authentication failed.');
  };

  const signInWithEmail = async (email: string, password: string): Promise<UserProfile | null> => {
    setProviderWarning(null);
    try {
      const cred = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
      return await loadUserProfile(cred.user);
    } catch (err) {
      return mapAuthError(err);
    }
  };

  const signInWithGoogle = async (): Promise<UserProfile | null> => {
    setProviderWarning(null);
    const provider = new GoogleAuthProvider();
    try {
      const cred = await signInWithPopup(requireAuth(), provider);
      return await loadUserProfile(cred.user);
    } catch (err) {
      return mapAuthError(err);
    }
  };

  const sendResetEmail = async (email: string): Promise<void> => {
    try {
      await sendPasswordResetEmail(requireAuth(), email.trim());
    } catch (err) {
      const authMsg = formatFirebaseAuthError(err, 'signin');
      if (authMsg) throw new Error(authMsg);
      throw err;
    }
  };

  const resendVerificationEmail = async (): Promise<void> => {
    const currentUser = requireAuth().currentUser;
    if (!currentUser || currentUser.isAnonymous) {
      throw new Error('Sign in with a staff account first.');
    }
    await sendEmailVerification(currentUser);
  };

  const ensureAnonymousCustomer = useCallback(async (): Promise<User | null> => {
    if (requireAuth().currentUser) return requireAuth().currentUser;
    if (inFlightAnonAuth.current) return inFlightAnonAuth.current;

    const promise = (async (): Promise<User | null> => {
      try {
        if (typeof requireAuth().authStateReady === 'function') {
          await requireAuth().authStateReady();
        }
        if (requireAuth().currentUser) return requireAuth().currentUser;
        const cred = await signInAnonymously(requireAuth());
        setProviderWarning(null);
        return cred.user;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
          setProviderWarning(
            'Anonymous sign-in is disabled in Firebase Console. Enable Authentication -> Sign-in method -> Anonymous so QR customers can place orders.'
          );
        } else if (code === 'auth/network-request-failed') {
          setProviderWarning(
            'Network error starting guest session. Check mobile internet connection and try again.'
          );
        } else if (code === 'auth/web-storage-unsupported') {
          setProviderWarning(
            'Browser storage is blocked in this in-app browser. Open this link in Chrome or Safari to place an order.'
          );
        } else if (code) {
          setProviderWarning(`Guest session failed (${code}). Try opening in Chrome or Safari.`);
        }
        return null;
      } finally {
        inFlightAnonAuth.current = null;
      }
    })();

    inFlightAnonAuth.current = promise;
    return promise;
  }, []);

  const signOut = async (): Promise<void> => {
    await firebaseSignOut(requireAuth());
    setProfile(null);
    setUnassignedUid(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        providerWarning,
        connectionError,
        unassignedUid,
        clearProviderWarning: () => setProviderWarning(null),
        retryProfileLoad,
        signInWithEmail,
        signInWithGoogle,
        sendResetEmail,
        resendVerificationEmail,
        ensureAnonymousCustomer,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
