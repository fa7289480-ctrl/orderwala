import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  sendEmailVerification,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';
import rawConfig from '../../firebase-applet-config.json';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || rawConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || rawConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || rawConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || rawConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || rawConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || rawConfig.appId,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID || rawConfig.firestoreDatabaseId,
};

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  const hasIndexedDb = typeof window !== 'undefined' && 'indexedDB' in window;
  const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined';

  if (hasIndexedDb) {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: hasBroadcastChannel
              ? persistentMultipleTabManager()
              : persistentSingleTabManager({ forceOwnership: false }),
          }),
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      // Fall through to in-memory long-polling Firestore when IndexedDB is restricted (e.g., private mode / WebViews)
    }
  }

  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

export function isTransientFirestoreOfflineError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore')
  );
}

/**
 * Validates Firestore server connectivity on startup as required by SDK guidelines.
 */
export async function testFirestoreConnection(): Promise<boolean> {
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

void testFirestoreConnection();

/**
 * Creates a Firebase Auth email/password account using an isolated secondary app instance
 * so the currently signed-in Owner or Super Admin session is never displaced.
 * If `onCreated` (e.g. writing Firestore user/restaurant docs) fails, rolls back by deleting
 * the newly created Auth account so no orphaned Auth accounts remain.
 */
export async function createStaffAuthAccount(
  email: string,
  password: string,
  onCreated?: (uid: string) => Promise<void>
): Promise<{ uid: string; verificationSent: boolean }> {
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
        // Verification dispatch is best-effort (do not fail account creation if blocked)
      }
    } catch (downstreamErr) {
      try {
        await deleteUser(credential.user);
      } catch {
        // Ignore secondary rollback failure; rethrow root error
      }
      throw downstreamErr;
    } finally {
      await firebaseSignOut(secondaryAuth).catch(() => undefined);
    }
    return { uid, verificationSent };
  } finally {
    await deleteApp(secondaryApp);
  }
}
