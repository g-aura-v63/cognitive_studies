import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { getFirebaseServices, isFirebaseConfigured } from "./config";

export interface AuthStateSnapshot {
  user: User | null;
  configured: boolean;
}

export type AuthActionResult =
  | { ok: true; user: User | null }
  | { ok: false; message: string };

function getAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  switch (code) {
    case "auth/popup-closed-by-user":
      return "Sign-in cancelled.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Please allow popups and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication settings.";
    case "auth/operation-not-allowed":
      return "Google sign-in is not enabled in Firebase Authentication.";
    case "auth/network-request-failed":
      return "Network error while signing in. Check your connection.";
    default:
      return "Could not sign in with Google. Please try again.";
  }
}

export function subscribeToAuthState(
  callback: (snapshot: AuthStateSnapshot) => void
): () => void {
  const services = getFirebaseServices();
  if (!services) {
    callback({ user: null, configured: isFirebaseConfigured() });
    return () => {};
  }

  return onAuthStateChanged(services.auth, (user) => {
    const googleUser = user && !user.isAnonymous ? user : null;
    callback({ user: googleUser, configured: true });
  });
}

export async function signInWithGoogle(): Promise<AuthActionResult> {
  const services = getFirebaseServices();
  if (!services) {
    return {
      ok: false,
      message:
        "Firebase is not configured yet. Add your NEXT_PUBLIC_FIREBASE_* values to .env.local and enable Google sign-in in Firebase Console.",
    };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const credential = await signInWithPopup(services.auth, provider);
    return { ok: true, user: credential.user };
  } catch (error) {
    return { ok: false, message: getAuthErrorMessage(error) };
  }
}

export async function signOutFromFirebase(): Promise<AuthActionResult> {
  const services = getFirebaseServices();
  if (!services) {
    return { ok: true, user: null };
  }

  try {
    await signOut(services.auth);
    return { ok: true, user: null };
  } catch {
    return { ok: false, message: "Could not sign out. Please try again." };
  }
}
