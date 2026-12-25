"use client";

import { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  signInWithGoogle,
  signOutFromFirebase,
  subscribeToAuthState,
} from "@/lib/firebase/auth";
import styles from "./MenuDrawer.module.css";

interface MenuDrawerProps {
  onAuthChanged?: () => void;
}

function getUserInitial(user: User): string {
  const source = user.displayName?.trim() || user.email?.trim() || "U";
  return source.charAt(0).toUpperCase();
}

export function MenuDrawer({ onAuthChanged }: MenuDrawerProps) {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [configured, setConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    return subscribeToAuthState((snapshot) => {
      setUser(snapshot.user);
      setConfigured(snapshot.configured);
    });
  }, []);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeButtonRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          setOpen(false);
        }
      };

      window.addEventListener("keydown", handleKeyDown);
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setMessage(null);
    const result = await signInWithGoogle();
    setBusy(false);

    if (result.ok) {
      setUser(result.user);
      onAuthChanged?.();
    } else {
      setMessage(result.message);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setMessage(null);
    const result = await signOutFromFirebase();
    setBusy(false);

    if (result.ok) {
      setUser(null);
      setMessage("Signed out.");
      onAuthChanged?.();
    } else {
      setMessage(result.message);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.menuButton}
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="side-menu"
      >
        <span className={styles.bar} aria-hidden="true" />
        <span className={styles.bar} aria-hidden="true" />
        <span className={styles.bar} aria-hidden="true" />
      </button>

      {open ? (
        <div
          className={styles.backdrop}
          onClick={() => setOpen(false)}
          role="presentation"
        >
          <aside
            id="side-menu"
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.drawerHeader}>
              <h2 className={styles.drawerTitle}>Menu</h2>
              <button
                ref={closeButtonRef}
                type="button"
                className={styles.closeButton}
                onClick={() => setOpen(false)}
                aria-label="Close menu"
              >
                ×
              </button>
            </div>

            <div className={styles.section}>
              <p className={styles.sectionLabel}>Account</p>

              {user ? (
                <div className={styles.accountCard}>
                  <div className={styles.userRow}>
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt=""
                        className={styles.avatar}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className={styles.avatarFallback} aria-hidden="true">
                        {getUserInitial(user)}
                      </span>
                    )}
                    <div className={styles.userInfo}>
                      <span className={styles.userName}>
                        {user.displayName || "Google Account"}
                      </span>
                      {user.email ? (
                        <span className={styles.userEmail}>{user.email}</span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.actionButton}
                    onClick={handleSignOut}
                    disabled={busy}
                  >
                    {busy ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.googleButton}
                  onClick={handleGoogleSignIn}
                  disabled={busy}
                >
                  <svg
                    className={styles.googleIcon}
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
                    />
                  </svg>
                  <span>{busy ? "Signing in…" : "Sign in with Google"}</span>
                </button>
              )}

              {!configured && !user ? (
                <p className={styles.hint}>
                  Add Firebase keys to <code>.env.local</code> and enable Google
                  sign-in in Firebase Console to activate login.
                </p>
              ) : null}

              {message ? (
                <p className={styles.statusMessage} role="status">
                  {message}
                </p>
              ) : null}
            </div>

            <div className={styles.footer}>
              <p className={styles.footerText}>8 → 550 → 0 RPM · 120 s cycle</p>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
