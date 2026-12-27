import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { DepartmentId, Incident } from '../shared/types';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Pass explicit firestoreDatabaseId (never rely on default)
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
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

export async function testFirestoreConnection(): Promise<{ ok: boolean; detail: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, detail: `Connected to ${firebaseConfig.firestoreDatabaseId}` };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      return { ok: false, detail: 'Firestore client appears offline — verify Firebase config.' };
    }
    return { ok: true, detail: `Reachable (${firebaseConfig.projectId})` };
  }
}

export async function signInWithGoogleFirebase() {
  const result = await signInWithPopup(auth, googleProvider);
  const fbUser = result.user;
  const idToken = await fbUser.getIdToken();

  // Upsert safe citizen profile in Firestore (rules forbid self-assigning elevated roles)
  const userRef = doc(db, 'users', fbUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists() && fbUser.email && fbUser.emailVerified) {
      await setDoc(userRef, {
        uid: fbUser.uid,
        fullName: (fbUser.displayName || fbUser.email.split('@')[0]).slice(0, 120),
        email: fbUser.email.slice(0, 180),
        role: 'citizen',
        departmentId: 'none',
        authProvider: 'google',
        emailVerified: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Non-fatal if profile write is denied/pending, backend session still verifies ID token
    console.warn('Firestore profile sync skipped:', err);
  }

  return { fbUser, idToken };
}

export async function signOutFirebase() {
  try {
    await firebaseSignOut(auth);
  } catch {
    // ignore if already signed out
  }
}

export async function saveIncidentToFirestore(incident: Incident): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = `incidents/${incident.id}`;
  try {
    await setDoc(doc(db, 'incidents', incident.id), {
      ticketCode: incident.ticketCode.slice(0, 40).replace(/[^a-zA-Z0-9_-]/g, '-'),
      title: incident.title.slice(0, 160),
      description: incident.description.slice(0, 2000),
      departmentId: incident.departmentId,
      zone: (incident.ward || 'Central Civic').slice(0, 80),
      address: (incident.address || 'City Center').slice(0, 240),
      lat: Number.isFinite(incident.lat) ? incident.lat : 28.6139,
      lng: Number.isFinite(incident.lng) ? incident.lng : 77.209,
      priorityScore: Math.max(0, Math.min(100, Number(incident.priorityScore) || 0)),
      effortScore: Math.max(0, Math.min(100, Number(incident.effortScore) || 0)),
      priorityLevel: incident.priorityLevel,
      status: incident.status,
      lifeThreatening: Boolean(incident.lifeThreatening),
      citizenConfirmed: Boolean(incident.citizenConfirmed),
      sensorConfirmed: Boolean(incident.sensorConfirmed),
      hasPhotoProof: Boolean(incident.proofPhotoUrl),
      reporterId: uid,
      reporterName: (incident.reporterName || auth.currentUser.displayName || 'Citizen').slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAiConversationToFirestore(params: {
  agentId: string;
  userMessage: string;
  agentReply: string;
  engine: string;
  outOfScope: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = 'aiConversations';
  try {
    await addDoc(collection(db, path), {
      ownerId: uid,
      agentId: params.agentId.slice(0, 40).replace(/[^a-zA-Z0-9_-]/g, '_'),
      userMessage: params.userMessage.slice(0, 1000),
      agentReply: params.agentReply.slice(0, 2500),
      engine: params.engine.slice(0, 80),
      outOfScope: Boolean(params.outOfScope),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadScopedFirestoreIncidents(deptId?: DepartmentId): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) return 0;
  const path = 'incidents';
  try {
    const q = deptId
      ? query(collection(db, path), where('departmentId', '==', deptId), limit(50))
      : query(collection(db, path), where('reporterId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export { firebaseConfig };
