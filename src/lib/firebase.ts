import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  sendEmailVerification,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  connectFirestoreEmulator,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

function readEnv(key: string): string | undefined {
  const val = import.meta.env[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

export function getMissingFirebaseEnvKeys(): string[] {
  return REQUIRED_ENV_KEYS.filter((k) => !readEnv(k));
}

export const firebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY') ?? '',
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN') ?? '',
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID') ?? '',
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET') ?? '',
  messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') ?? '',
  appId: readEnv('VITE_FIREBASE_APP_ID') ?? '',
  firestoreDatabaseId: readEnv('VITE_FIREBASE_DATABASE_ID') || undefined,
};

export const isFirebaseConfigured = getMissingFirebaseEnvKeys().length === 0;

let app: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);
  } catch (err) {
    console.error('[OrderWala] Firebase app init failed:', err);
    app = null;
  }
}

function createFirestoreInstance(firebaseApp: FirebaseApp): Firestore {
  const hasIndexedDb = typeof window !== 'undefined' && 'indexedDB' in window;
  const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined';
  const dbId = firebaseConfig.firestoreDatabaseId;

  if (hasIndexedDb) {
    try {
      return initializeFirestore(
        firebaseApp,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: hasBroadcastChannel
              ? persistentMultipleTabManager()
              : persistentSingleTabManager({ forceOwnership: false }),
          }),
        },
        dbId
      );
    } catch {
      // Fall through when IndexedDB is restricted (private mode / WebViews)
    }
  }

  try {
    return initializeFirestore(
      firebaseApp,
      {
        experimentalAutoDetectLongPolling: true,
      },
      dbId
    );
  } catch {
    return dbId ? getFirestore(firebaseApp, dbId) : getFirestore(firebaseApp);
  }
}

if (app) {
  try {
    dbInstance = createFirestoreInstance(app);
  } catch (err) {
    console.error('[OrderWala] Firestore init failed:', err);
    dbInstance = null;
  }
  try {
    authInstance = getAuth(app);
  } catch (err) {
    console.error('[OrderWala] Auth init failed:', err);
    authInstance = null;
  }

  if (import.meta.env.DEV && readEnv('VITE_FIREBASE_USE_EMULATORS') === 'true') {
    if (dbInstance) connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
    if (authInstance) {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
    }
  }
}

/** Null-safe Firestore export for UI/config checks. Services should use requireDb(). */
export const db: Firestore | null = dbInstance;
/** Null-safe Auth export for UI/config checks. Services should use requireAuth(). */
export const auth: Auth | null = authInstance;

export function requireDb(): Firestore {
  if (!dbInstance) {
    throw new Error('Firestore is not configured or could not be initialized. Check Firebase environment variables and browser storage/network access.');
  }
  return dbInstance;
}

export function requireAuth(): Auth {
  if (!authInstance) {
    throw new Error('Firebase Authentication is not configured or could not be initialized. Check Firebase environment variables.');
  }
  return authInstance;
}

export function isTransientFirestoreOfflineError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore')
  );
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (!db || !isFirebaseConfigured) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (isTransientFirestoreOfflineError(error)) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        return true;
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error(
            'Firestore connection failed: the client is offline. Check Firebase config.'
          );
        }
        return false;
      }
    }
    return false;
  }
}

if (isFirebaseConfigured && db) {
  void testFirestoreConnection();
}

export async function createStaffAuthAccount(
  email: string,
  password: string,
  onCreated?: (uid: string) => Promise<void>
): Promise<{ uid: string; verificationSent: boolean }> {
  if (!isFirebaseConfigured || !app) {
    throw new Error('Firebase is not configured. Missing environment variables.');
  }
  const secondaryApp = initializeApp(
    firebaseConfig,
    `staff-creator-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = credential.user.uid;
    let verificationSent = false;
    try {
      if (onCreated) {
        await onCreated(uid);
      }
      try {
        await sendEmailVerification(credential.user);
        verificationSent = true;
      } catch {
        // Verification dispatch is best-effort
      }
    } catch (downstreamErr) {
      try {
        await deleteUser(credential.user);
      } catch {
        // Ignore secondary rollback failure
      }
      throw downstreamErr;
    } finally {
      try {
        await deleteApp(secondaryApp);
      } catch {
        // ignore
      }
    }
    return { uid, verificationSent };
  } catch (err) {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // ignore
    }
    throw err;
  }
}
