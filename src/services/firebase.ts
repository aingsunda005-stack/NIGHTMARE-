import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserProfile } from '../game/types';

const app = initializeApp(firebaseConfig);
export const rtdb = getDatabase(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
  path: string | null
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();

const GUEST_PROFILE_KEY = 'nightmare_guest_profile_v1';

export function createDefaultProfile(
  uid: string,
  username: string,
  isGuest: boolean
): UserProfile {
  const cleanName = username.trim().slice(0, 24) || 'Survivor';
  return {
    uid,
    username: cleanName,
    avatarId: 'avatar_paramedic',
    characterId: 'survivor_jacket',
    level: 1,
    xp: 0,
    coins: 120,
    matchesPlayed: 0,
    escapes: 0,
    deaths: 0,
    unlockedItems: ['survivor_jacket'],
    lastDailyClaim: '',
    isGuest,
  };
}

export function loadLocalGuestProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      if (parsed && parsed.uid && parsed.username) {
        return { ...parsed, isGuest: true };
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh = createDefaultProfile(
    `guest_${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    `Guest_${Math.floor(100 + Math.random() * 899)}`,
    true
  );
  saveLocalGuestProfile(fresh);
  return fresh;
}

export function saveLocalGuestProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export async function loadOrCreateFirestoreProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: String(data.uid || user.uid),
        username: String(data.username || user.displayName || 'Survivor').slice(0, 24),
        avatarId: String(data.avatarId || 'avatar_paramedic'),
        characterId: String(data.characterId || 'survivor_jacket'),
        level: Number(data.level) || 1,
        xp: Number(data.xp) || 0,
        coins: Number(data.coins) || 0,
        matchesPlayed: Number(data.matchesPlayed) || 0,
        escapes: Number(data.escapes) || 0,
        deaths: Number(data.deaths) || 0,
        unlockedItems: Array.isArray(data.unlockedItems)
          ? data.unlockedItems.map(String).slice(0, 30)
          : ['survivor_jacket'],
        lastDailyClaim: String(data.lastDailyClaim || ''),
        isGuest: user.isAnonymous,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const fallbackName =
    user.displayName ||
    user.email?.split('@')[0] ||
    `Survivor_${user.uid.slice(0, 4).toUpperCase()}`;
  const profile = createDefaultProfile(user.uid, fallbackName, user.isAnonymous);

  try {
    await setDoc(ref, {
      uid: profile.uid,
      username: profile.username,
      avatarId: profile.avatarId,
      characterId: profile.characterId,
      level: profile.level,
      xp: profile.xp,
      coins: profile.coins,
      matchesPlayed: profile.matchesPlayed,
      escapes: profile.escapes,
      deaths: profile.deaths,
      unlockedItems: profile.unlockedItems,
      lastDailyClaim: profile.lastDailyClaim,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return profile;
}

export async function persistUserProfile(profile: UserProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) {
    saveLocalGuestProfile(profile);
    return;
  }
  const path = `users/${profile.uid}`;
  const ref = doc(db, 'users', profile.uid);
  try {
    await updateDoc(ref, {
      username: profile.username.trim().slice(0, 24) || 'Survivor',
      avatarId: profile.avatarId.slice(0, 32),
      characterId: profile.characterId.slice(0, 32),
      level: Math.max(1, Math.round(profile.level)),
      xp: Math.max(0, Math.round(profile.xp)),
      coins: Math.max(0, Math.round(profile.coins)),
      matchesPlayed: Math.max(0, Math.round(profile.matchesPlayed)),
      escapes: Math.max(0, Math.round(profile.escapes)),
      deaths: Math.max(0, Math.round(profile.deaths)),
      unlockedItems: profile.unlockedItems.slice(0, 30),
      lastDailyClaim: profile.lastDailyClaim.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loginWithGoogle(): Promise<UserProfile> {
  const cred = await signInWithPopup(auth, googleProvider);
  return loadOrCreateFirestoreProfile(cred.user);
}

export async function loginWithEmail(email: string, password: string): Promise<UserProfile> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return loadOrCreateFirestoreProfile(cred.user);
}

export async function registerWithEmail(
  email: string,
  password: string,
  username: string
): Promise<UserProfile> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const profile = await loadOrCreateFirestoreProfile(cred.user);
  const updated = { ...profile, username: username.trim().slice(0, 24) || profile.username };
  await persistUserProfile(updated);
  return updated;
}

export async function loginAsGuest(): Promise<UserProfile> {
  try {
    const cred = await signInAnonymously(auth);
    return loadOrCreateFirestoreProfile(cred.user);
  } catch {
    // If Anonymous Auth isn't enabled in Firebase Console, keep local guest profile playable
    return loadLocalGuestProfile();
  }
}

export async function logoutAccount(): Promise<UserProfile> {
  if (auth.currentUser) {
    await signOut(auth);
  }
  return loadLocalGuestProfile();
}

export function subscribeAuth(
  onUser: (profile: UserProfile) => void
): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        const profile = await loadOrCreateFirestoreProfile(user);
        onUser(profile);
      } catch {
        onUser(loadLocalGuestProfile());
      }
    } else {
      onUser(loadLocalGuestProfile());
    }
  });
}
