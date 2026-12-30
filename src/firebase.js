import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Complete any pending mobile redirect login cleanly on startup
getRedirectResult(auth).catch(() => {});

// Native Android APK callback: receives Google OAuth tokens back from chategy://login deep link
if (typeof window !== 'undefined') {
  window.__completeApkGoogleLogin = async (idToken, accessToken) => {
    try {
      const cred = GoogleAuthProvider.credential(idToken || null, accessToken || null);
      await signInWithCredential(auth, cred);
    } catch (err) {
      console.error('APK Google credential login error:', err);
    }
  };
}

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email
        })) || []
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getStandaloneUrl() {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export async function signInForApkBridge() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const cred = GoogleAuthProvider.credentialFromResult(result);
  const idToken = cred?.idToken || '';
  const accessToken = cred?.accessToken || '';
  if (!idToken && !accessToken) {
    throw new Error('لم يتم استلام بيانات تسجيل الدخول من جوجل.');
  }
  const hash = `idToken=${encodeURIComponent(idToken)}&accessToken=${encodeURIComponent(accessToken)}`;
  window.location.href = `chategy://login#${hash}`;
  return result.user;
}

export async function signInWithGoogle(loginHint = '') {
  // If running inside our standalone Android APK WebView, use native Chrome OAuth -> chategy://login bridge!
  if (typeof window !== 'undefined' && window.ChatEGYNative && typeof window.ChatEGYNative.startGoogleLogin === 'function') {
    window.ChatEGYNative.startGoogleLogin(typeof loginHint === 'string' ? loginHint : '');
    return null;
  }

  const currentUrl = new URL(window.location.href);
  if (currentUrl.hostname === '127.0.0.1') {
    currentUrl.hostname = 'localhost';
    window.location.replace(currentUrl.toString());
    return null;
  }
  const provider = new GoogleAuthProvider();
  const params = { prompt: 'select_account' };
  if (typeof loginHint === 'string' && loginHint.includes('@')) {
    params.login_hint = loginHint.trim();
  }
  provider.setCustomParameters(params);
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    const code = err?.code || '';
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (isMobile && (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutUser() {
  await signOut(auth);
}
