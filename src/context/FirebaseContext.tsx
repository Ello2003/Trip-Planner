import React, { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, setDoc, deleteDoc, onSnapshot, getDocs, getDoc, query, orderBy, limit, runTransaction } from 'firebase/firestore';
import { auth, db, googleProvider, isTransientFirestoreError, testFirestoreConnection } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrors';
import { validateFirestorePayloadSize } from '../utils/firebaseSyncHelpers';
import { sanitizeSettingsForExport } from '../utils/security';
import {
  CloudSyncStatus,
  PendingSyncOperation,
  SyncConflictRecord,
  buildSanitizedCloudStateEnvelope,
  deriveTruthfulSyncStatus,
  enqueuePendingOperation,
  evaluateTripSyncPrecondition,
  loadPendingSyncQueue,
  replayPendingSyncQueue,
  savePendingSyncQueue
} from '../utils/cloudSyncEngine';
import { Trip, Settings, Category, Sheet, BackupSnapshot, AppState } from '../types';

export type { CloudSyncStatus, SyncConflictRecord, PendingSyncOperation };

interface FirebaseContextType {
  user: User | null;
  authLoading: boolean;
  syncStatus: CloudSyncStatus;
  pendingCount: number;
  conflicts: SyncConflictRecord[];
  lastSyncTime: number | null;
  errorMessage: string | null;
  isCloudConnected: boolean;
  isOnline: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncTripToCloud: (trip: Trip, expectedRemoteUpdatedAt?: number | null) => Promise<boolean>;
  deleteTripFromCloud: (tripId: string) => Promise<boolean>;
  syncMetaToCloud: (settings: Settings, categories: Category[], sheets: Sheet[]) => Promise<boolean>;
  syncWorkspaceToCloud: (state: AppState) => Promise<boolean>;
  pullAllFromCloud: () => Promise<{ trips: Trip[]; settings?: Settings; categories?: Category[]; sheets?: Sheet[] } | null>;
  retryPendingSync: () => Promise<{ syncedCount: number; conflictCount: number }>;
  clearConflict: (tripId: string) => void;
  createCloudBackup: (name: string, state: AppState, trigger?: 'auto' | 'manual' | 'checkpoint', changesSummary?: string) => Promise<BackupSnapshot | null>;
  listCloudBackups: () => Promise<BackupSnapshot[]>;
  deleteCloudBackup: (backupId: string) => Promise<boolean>;
}

const FirebaseContext = createContext<FirebaseContextType | undefined>(undefined);

export const FirebaseProvider: React.FC<{
  children: ReactNode;
  onRemoteTripsUpdated?: (remoteTrips: Trip[]) => void;
}> = ({ children, onRemoteTripsUpdated }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCloudConnected, setIsCloudConnected] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [pendingQueue, setPendingQueue] = useState<PendingSyncOperation[]>(() => loadPendingSyncQueue());
  const [conflicts, setConflicts] = useState<SyncConflictRecord[]>([]);

  const pendingQueueRef = useRef<PendingSyncOperation[]>(pendingQueue);
  pendingQueueRef.current = pendingQueue;

  const updatePendingQueue = useCallback((updater: (prev: PendingSyncOperation[]) => PendingSyncOperation[]) => {
    setPendingQueue(prev => {
      const next = updater(prev);
      pendingQueueRef.current = next;
      savePendingSyncQueue(next);
      return next;
    });
  }, []);

  const syncStatus: CloudSyncStatus = deriveTruthfulSyncStatus({
    isSignedIn: Boolean(user),
    isOnline: isOnline && (isCloudConnected || !user),
    isSyncing,
    pendingCount: pendingQueue.length,
    conflictCount: conflicts.length,
    hasError
  });

  // 1. Browser network status & Firestore connectivity probe
  useEffect(() => {
    const checkConn = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
        setIsCloudConnected(false);
        return;
      }
      testFirestoreConnection().then(ok => {
        setIsCloudConnected(ok);
      });
    };
    checkConn();

    const handleOnline = () => {
      setIsOnline(true);
      checkConn();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setIsCloudConnected(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        checkConn();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // 2. Auth listener (strictly read-only on sign-in — never overwrites remote records)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setAuthLoading(false);
      if (!currentUser) {
        setHasError(false);
        setErrorMessage(null);
        setConflicts([]);
      }
    });
    return () => unsubscribe();
  }, []);

  // 3. Realtime trips subscription when user is authenticated
  useEffect(() => {
    if (!user) return;

    const tripsColPath = `users/${user.uid}/trips`;
    const colRef = collection(db, 'users', user.uid, 'trips');

    const unsubscribe = onSnapshot(
      colRef,
      snapshot => {
        const remoteTrips: Trip[] = [];
        snapshot.forEach(docSnap => {
          remoteTrips.push(docSnap.data() as Trip);
        });
        if (remoteTrips.length > 0 && onRemoteTripsUpdated) {
          onRemoteTripsUpdated(remoteTrips);
        }
        setIsCloudConnected(true);
        setHasError(false);
        setLastSyncTime(Date.now());
      },
      error => {
        if (isTransientFirestoreError(error)) {
          setIsCloudConnected(false);
          return;
        }
        console.error('Firestore snapshot error:', error);
        setHasError(true);
        setErrorMessage(error.message);
        handleFirestoreError(error, OperationType.GET, tripsColPath);
      }
    );

    return () => unsubscribe();
  }, [user, onRemoteTripsUpdated]);

  const executeTripTransaction = useCallback(
    async (
      uidValue: string,
      trip: Trip,
      expectedRemoteUpdatedAt: number | null
    ): Promise<
      | { ok: true; updatedAt: number }
      | { ok: false; conflict: SyncConflictRecord }
      | { ok: false; error: string; retryable: boolean }
    > => {
      const sizeCheck = validateFirestorePayloadSize(trip);
      if (!sizeCheck.ok) {
        return { ok: false, error: sizeCheck.error || 'Trip exceeds cloud document size limit.', retryable: false };
      }
      const tripRef = doc(db, 'users', uidValue, 'trips', trip.id);
      const writeTimestamp = trip.updatedAt || Date.now();

      try {
        let detectedConflict: SyncConflictRecord | null = null;
        await runTransaction(db, async transaction => {
          const remoteSnap = await transaction.get(tripRef);
          const remoteTrip = remoteSnap.exists() ? (remoteSnap.data() as Trip) : null;
          const check = evaluateTripSyncPrecondition(trip, remoteTrip, expectedRemoteUpdatedAt);
          if ('conflict' in check) {
            detectedConflict = check.conflict;
            return;
          }
          if (!check.noOp) {
            transaction.set(tripRef, {
              ...trip,
              ownerId: uidValue,
              updatedAt: writeTimestamp
            });
          }
        });

        if (detectedConflict) {
          return { ok: false, conflict: detectedConflict };
        }
        return { ok: true, updatedAt: writeTimestamp };
      } catch (error: any) {
        const code = String(error?.code || '');
        const msg = error?.message || 'Failed to sync trip to cloud';
        const retryable =
          code === 'unavailable' ||
          code === 'deadline-exceeded' ||
          code === 'aborted' ||
          msg.toLowerCase().includes('offline') ||
          msg.toLowerCase().includes('network');
        return { ok: false, error: msg, retryable };
      }
    },
    []
  );

  const retryPendingSync = useCallback(async (): Promise<{ syncedCount: number; conflictCount: number }> => {
    if (!user || !isOnline || pendingQueueRef.current.length === 0) {
      return { syncedCount: 0, conflictCount: conflicts.length };
    }
    setIsSyncing(true);
    setHasError(false);
    setErrorMessage(null);

    try {
      const result = await replayPendingSyncQueue(pendingQueueRef.current, {
        upsertTrip: (trip, expectedRemoteUpdatedAt) =>
          executeTripTransaction(user.uid, trip, expectedRemoteUpdatedAt),
        deleteTrip: async tripId => {
          try {
            await deleteDoc(doc(db, 'users', user.uid, 'trips', tripId));
            return { ok: true };
          } catch (err: any) {
            return { ok: false, error: err?.message || 'Failed to delete remote trip', retryable: true };
          }
        }
      });

      updatePendingQueue(() => result.remainingQueue);
      if (result.conflicts.length > 0) {
        setConflicts(prev => {
          const byId = new Map(prev.map(c => [c.tripId, c]));
          result.conflicts.forEach(c => byId.set(c.tripId, c));
          return [...byId.values()];
        });
      }
      if (result.failedErrors.length > 0) {
        setHasError(true);
        setErrorMessage(result.failedErrors[0]);
      } else if (result.syncedCount > 0) {
        setLastSyncTime(Date.now());
      }
      return { syncedCount: result.syncedCount, conflictCount: result.conflicts.length };
    } finally {
      setIsSyncing(false);
    }
  }, [user, isOnline, conflicts.length, executeTripTransaction, updatePendingQueue]);

  // Automatic replay when returning online while signed in
  useEffect(() => {
    if (user && isOnline && isCloudConnected && pendingQueueRef.current.length > 0) {
      retryPendingSync().catch(() => {});
    }
  }, [user, isOnline, isCloudConnected, retryPendingSync]);

  const signInWithGoogle = useCallback(async () => {
    try {
      setIsSyncing(true);
      setHasError(false);
      setErrorMessage(null);
      await signInWithPopup(auth, googleProvider);
      setIsCloudConnected(true);
    } catch (err: any) {
      console.error('Google sign-in error:', err);
      setHasError(true);
      setErrorMessage(err.message || 'Failed to sign in with Google');
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      setHasError(false);
      setErrorMessage(null);
      setConflicts([]);
    } catch (err: any) {
      console.error('Sign-out error:', err);
      setErrorMessage(err.message);
    }
  }, []);

  const syncTripToCloud = useCallback(
    async (trip: Trip, expectedRemoteUpdatedAt?: number | null): Promise<boolean> => {
      if (!user) {
        return true;
      }

      // If offline, queue safely for replay upon reconnection without losing edits
      if (!isOnline) {
        updatePendingQueue(prev =>
          enqueuePendingOperation(prev, {
            kind: 'upsert_trip',
            tripId: trip.id,
            trip,
            expectedRemoteUpdatedAt: expectedRemoteUpdatedAt ?? null,
            lastError: 'Queued while offline'
          })
        );
        return false;
      }

      setIsSyncing(true);
      setHasError(false);
      setErrorMessage(null);

      try {
        const res = await executeTripTransaction(user.uid, trip, expectedRemoteUpdatedAt ?? null);
        if (res.ok) {
          // Clear any stale pending ops or resolved conflict for this trip
          updatePendingQueue(prev => prev.filter(op => !(op.kind === 'upsert_trip' && op.tripId === trip.id)));
          setConflicts(prev => prev.filter(c => c.tripId !== trip.id));
          setLastSyncTime(Date.now());
          return true;
        }
        if ('conflict' in res) {
          const conflictRecord = res.conflict;
          updatePendingQueue(prev => prev.filter(op => !(op.kind === 'upsert_trip' && op.tripId === trip.id)));
          setConflicts(prev => {
            const others = prev.filter(c => c.tripId !== conflictRecord.tripId);
            return [conflictRecord, ...others];
          });
          setErrorMessage(conflictRecord.summary);
          return false;
        }

        // Network or payload failure
        if ('error' in res) {
          if (res.retryable) {
            updatePendingQueue(prev =>
              enqueuePendingOperation(prev, {
                kind: 'upsert_trip',
                tripId: trip.id,
                trip,
                expectedRemoteUpdatedAt: expectedRemoteUpdatedAt ?? null,
                lastError: res.error
              })
            );
          }
          setHasError(true);
          setErrorMessage(res.error);
        }
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [user, isOnline, executeTripTransaction, updatePendingQueue]
  );

  const deleteTripFromCloud = useCallback(
    async (tripId: string): Promise<boolean> => {
      if (!user) return true;
      if (!isOnline) {
        updatePendingQueue(prev => enqueuePendingOperation(prev, { kind: 'delete_trip', tripId }));
        return false;
      }

      const docPath = `users/${user.uid}/trips/${tripId}`;
      setIsSyncing(true);
      setHasError(false);

      try {
        await deleteDoc(doc(db, 'users', user.uid, 'trips', tripId));
        setLastSyncTime(Date.now());
        return true;
      } catch (error: any) {
        if (isTransientFirestoreError(error)) {
          setIsCloudConnected(false);
          updatePendingQueue(prev => enqueuePendingOperation(prev, { kind: 'delete_trip', tripId }));
          return false;
        }
        setHasError(true);
        setErrorMessage(error.message || 'Failed to delete trip from cloud');
        handleFirestoreError(error, OperationType.DELETE, docPath);
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [user, isOnline, updatePendingQueue]
  );

  const syncMetaToCloud = useCallback(
    async (settings: Settings, categories: Category[], sheets: Sheet[]): Promise<boolean> => {
      if (!user) return true;

      const docPath = `users/${user.uid}/meta/settings`;
      const safeSettings = sanitizeSettingsForExport(settings);
      const payload = {
        userId: user.uid,
        settings: safeSettings,
        categories,
        sheets,
        updatedAt: Date.now()
      };
      const sizeCheck = validateFirestorePayloadSize(payload);
      if (!sizeCheck.ok) {
        setHasError(true);
        setErrorMessage(sizeCheck.error || 'Settings payload too large for cloud sync.');
        return false;
      }
      try {
        await setDoc(doc(db, 'users', user.uid, 'meta', 'settings'), payload);
        setLastSyncTime(Date.now());
        return true;
      } catch (error: any) {
        if (isTransientFirestoreError(error)) {
          setIsCloudConnected(false);
          return false;
        }
        setHasError(true);
        setErrorMessage(error.message || 'Failed to sync settings');
        handleFirestoreError(error, OperationType.WRITE, docPath);
        return false;
      }
    },
    [user]
  );

  const syncWorkspaceToCloud = useCallback(
    async (state: AppState): Promise<boolean> => {
      if (!user || !isOnline) return false;
      const envelope = buildSanitizedCloudStateEnvelope(state);
      // Store non-trip workspace collections under users/{uid}/meta/workspace (already covered by existing rules)
      const { trips: _trips, ...workspaceOnly } = envelope;
      const payload = {
        userId: user.uid,
        ...workspaceOnly,
        updatedAt: Date.now()
      };
      const sizeCheck = validateFirestorePayloadSize(payload);
      if (!sizeCheck.ok) {
        return false;
      }
      try {
        await setDoc(doc(db, 'users', user.uid, 'meta', 'workspace'), payload);
        setLastSyncTime(Date.now());
        return true;
      } catch (error: any) {
        console.warn('Workspace cloud meta sync skipped:', error?.message || error);
        return false;
      }
    },
    [user, isOnline]
  );

  const pullAllFromCloud = useCallback(async () => {
    if (!user) return null;

    const tripsColPath = `users/${user.uid}/trips`;
    try {
      const snap = await getDocs(collection(db, 'users', user.uid, 'trips'));
      const trips: Trip[] = [];
      snap.forEach(d => trips.push(d.data() as Trip));
      let settings: Settings | undefined;
      let categories: Category[] | undefined;
      let sheets: Sheet[] | undefined;
      try {
        const metaSnap = await getDoc(doc(db, 'users', user.uid, 'meta', 'settings'));
        if (metaSnap.exists()) {
          const data = metaSnap.data() as any;
          settings = data.settings;
          categories = data.categories;
          sheets = data.sheets;
        }
      } catch {
        // Optional meta read
      }
      return { trips, settings, categories, sheets };
    } catch (error) {
      if (isTransientFirestoreError(error)) {
        setIsCloudConnected(false);
        return null;
      }
      handleFirestoreError(error, OperationType.LIST, tripsColPath);
      return null;
    }
  }, [user]);

  const clearConflict = useCallback((tripId: string) => {
    setConflicts(prev => prev.filter(c => c.tripId !== tripId));
  }, []);

  const createCloudBackup = useCallback(
    async (
      name: string,
      state: AppState,
      trigger: 'auto' | 'manual' | 'checkpoint' = 'manual',
      changesSummary?: string
    ): Promise<BackupSnapshot | null> => {
      if (!user) return null;

      const backupId = `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const tripsSummary = (state.trips || []).map(t => ({
        id: t.id,
        name: t.name,
        year: t.year,
        status: t.status,
        budget: Number(t.budget) || 0,
        expenseCount: t.expenses?.length || 0,
        planItemCount: t.planItems?.length || 0,
        country: t.country
      }));

      const fullStateEnvelope = buildSanitizedCloudStateEnvelope(state);
      const snapshotDoc: BackupSnapshot = {
        id: backupId,
        name: name || `Snapshot ${new Date().toLocaleDateString('en-GB')}`,
        trigger,
        timestamp: Date.now(),
        tripCount: state.trips.length,
        tripsSummary,
        changesSummary: changesSummary || `${state.trips.length} trip(s), ${(state.reservations || []).length} reservation(s), ${state.categories.length} categories`,
        ownerId: user.uid,
        state: fullStateEnvelope as BackupSnapshot['state']
      };

      const sizeCheck = validateFirestorePayloadSize(snapshotDoc);
      if (!sizeCheck.ok) {
        setHasError(true);
        setErrorMessage(sizeCheck.error || 'Backup exceeds cloud snapshot size limit — export a local ZIP archive instead.');
        return null;
      }

      const docPath = `users/${user.uid}/backups/${backupId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'backups', backupId), snapshotDoc);
        setLastSyncTime(Date.now());
        return snapshotDoc;
      } catch (error: any) {
        if (isTransientFirestoreError(error)) {
          setIsCloudConnected(false);
          setErrorMessage('Cloud backup temporarily unavailable while offline.');
          return null;
        }
        console.error('Failed to create cloud backup:', error);
        handleFirestoreError(error, OperationType.WRITE, docPath);
        return null;
      }
    },
    [user]
  );

  const listCloudBackups = useCallback(async (): Promise<BackupSnapshot[]> => {
    if (!user) return [];

    const backupsColPath = `users/${user.uid}/backups`;
    try {
      const q = query(collection(db, 'users', user.uid, 'backups'), orderBy('timestamp', 'desc'), limit(30));
      const snap = await getDocs(q);
      const list: BackupSnapshot[] = [];
      snap.forEach(d => {
        list.push(d.data() as BackupSnapshot);
      });
      return list;
    } catch (error: any) {
      if (isTransientFirestoreError(error)) {
        setIsCloudConnected(false);
        return [];
      }
      console.error('Failed to list cloud backups:', error);
      handleFirestoreError(error, OperationType.LIST, backupsColPath);
      return [];
    }
  }, [user]);

  const deleteCloudBackup = useCallback(
    async (backupId: string): Promise<boolean> => {
      if (!user) return false;

      const docPath = `users/${user.uid}/backups/${backupId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'backups', backupId));
        return true;
      } catch (error: any) {
        if (isTransientFirestoreError(error)) {
          setIsCloudConnected(false);
          return false;
        }
        console.error('Failed to delete cloud backup:', error);
        handleFirestoreError(error, OperationType.DELETE, docPath);
        return false;
      }
    },
    [user]
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authLoading,
        syncStatus,
        pendingCount: pendingQueue.length,
        conflicts,
        lastSyncTime,
        errorMessage,
        isCloudConnected,
        isOnline,
        signInWithGoogle,
        signOutUser,
        syncTripToCloud,
        deleteTripFromCloud,
        syncMetaToCloud,
        syncWorkspaceToCloud,
        pullAllFromCloud,
        retryPendingSync,
        clearConflict,
        createCloudBackup,
        listCloudBackups,
        deleteCloudBackup
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export const useFirebase = (): FirebaseContextType => {
  const context = useContext(FirebaseContext);
  if (!context) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return context;
};
