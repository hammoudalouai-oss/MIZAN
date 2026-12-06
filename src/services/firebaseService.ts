import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MizanState } from '../types/mizan';
import { storageService } from './storageService';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface CloudNote {
  id: string;
  ownerId: string;
  title: string;
  domain: string;
  content: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let connectionTested = false;

function getFirebaseInstances(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  if (!cachedDb) {
    cachedDb = firebaseConfig.firestoreDatabaseId
      ? getFirestore(cachedApp, firebaseConfig.firestoreDatabaseId)
      : getFirestore(cachedApp);
  }
  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const { auth } = getFirebaseInstances();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Startup Firestore connectivity check required by SDK guidelines.
 */
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    const { db } = getFirebaseInstances();
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

export const firebaseService = {
  getCurrentUser(): User | null {
    return getFirebaseInstances().auth.currentUser;
  },

  subscribeAuth(callback: (user: User | null) => void): () => void {
    const { auth } = getFirebaseInstances();
    void testFirestoreConnection();
    return onAuthStateChanged(auth, callback);
  },

  async signInWithGoogle(): Promise<User> {
    const { auth, db } = getFirebaseInstances();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    const user = credential.user;

    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: (user.displayName || 'مستخدم مِيزَان').slice(0, 120),
          email: (user.email || '').slice(0, 180),
          ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          userRef,
          {
            displayName: (user.displayName || 'مستخدم مِيزَان').slice(0, 120),
            ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    return user;
  },

  async signOutUser(): Promise<void> {
    const { auth } = getFirebaseInstances();
    await signOut(auth);
  },

  async saveCloudWorkspace(uid: string, state: MizanState): Promise<void> {
    const { db } = getFirebaseInstances();
    const docPath = `users/${uid}/workspace/mizan`;
    const sanitizedState = stripUndefinedDeep({
      ...state,
      health: {
        ...state.health,
        photos: [],
      },
    });
    if (JSON.stringify(sanitizedState).length > 900_000) {
      throw new Error('حجم بياناتك أكبر من الحد المسموح للمزامنة السحابية (1 ميجابايت).');
    }
    try {
      await setDoc(doc(db, 'users', uid, 'workspace', 'mizan'), {
        ownerId: uid,
        schemaVersion: state.version || 6,
        payload: sanitizedState,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  },

  async loadCloudWorkspace(uid: string): Promise<MizanState | null> {
    const { db } = getFirebaseInstances();
    const docPath = `users/${uid}/workspace/mizan`;
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'workspace', 'mizan'));
      if (!snap.exists()) return null;
      const data = snap.data() as { payload?: MizanState } | undefined;
      const payload = data?.payload;
      if (!payload) return null;
      const localPhotos = storageService.peekLocalPhotos();
      const photos = localPhotos.length > 0 ? localPhotos : payload.health?.photos ?? [];
      return {
        ...payload,
        health: {
          ...payload.health,
          photos,
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  },

  async saveNote(uid: string, note: { id: string; title: string; domain: string; content: string }): Promise<void> {
    const { db } = getFirebaseInstances();
    const docPath = `users/${uid}/notes/${note.id}`;
    const noteRef = doc(db, 'users', uid, 'notes', note.id);
    const basePayload = {
      title: note.title.slice(0, 160),
      domain: note.domain.slice(0, 32),
      content: note.content.slice(0, 4000),
      updatedAt: serverTimestamp(),
    };
    try {
      const existingSnap = await getDoc(noteRef);
      if (existingSnap.exists()) {
        await updateDoc(noteRef, basePayload);
      } else {
        await setDoc(noteRef, {
          ownerId: uid,
          ...basePayload,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  },

  async listNotes(uid: string): Promise<CloudNote[]> {
    const { db } = getFirebaseInstances();
    const listPath = `users/${uid}/notes`;
    try {
      const q = query(
        collection(db, 'users', uid, 'notes'),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc')
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudNote, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, listPath);
    }
  },

  async deleteNote(uid: string, noteId: string): Promise<void> {
    const { db } = getFirebaseInstances();
    const docPath = `users/${uid}/notes/${noteId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  },
};
