import { initializeApp, FirebaseError } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
  type Firestore
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createResilientFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createResilientFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export function isTransientFirestoreError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'resource-exhausted' ||
    code === 'cancelled'
  ) {
    return true;
  }
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('network') ||
    msg.includes('unavailable')
  );
}

let inFlightConnectionProbe: Promise<boolean> | null = null;

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  if (inFlightConnectionProbe) {
    return inFlightConnectionProbe;
  }

  inFlightConnectionProbe = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      if (isTransientFirestoreError(error)) {
        return false;
      }

      if (error instanceof FirebaseError) {
        const code = error.code;
        if (
          code === 'permission-denied' ||
          code === 'failed-precondition' ||
          code === 'auth/invalid-user-token' ||
          code === 'auth/user-token-expired'
        ) {
          console.warn('Firestore connection check reached the server but access is restricted:', code);
          return false;
        }
      }

      console.warn('Firestore connection check failed:', error);
      return false;
    } finally {
      inFlightConnectionProbe = null;
    }
  })();

  return inFlightConnectionProbe;
}

