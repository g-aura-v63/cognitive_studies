"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { getFirebaseServices } from "@/lib/firebase/config";
import { signInWithGoogle } from "@/lib/firebase/auth";
import { STUDY_TITLE, ages, sexes, requestStudy, type Profile } from "@/lib/study";
import copy from "./consent.json";
import styles from "./Onboarding.module.css";

export type ConsentEvent = { id: string; timestamp: string; pending?: string };
export type Participant = {
  user: User;
  profile: Profile;
  consent: ConsentEvent;
};

function Consent({
  user,
  accept,
}: {
  user: User;
  accept: (event: ConsentEvent) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const event = useRef<{ id: string; timestamp: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    const dialog = modal.current!;
    const content = body.current!;
    dialog.showModal();
    content.focus();
    function check() {
      if (content.scrollHeight - content.clientHeight - content.scrollTop <= 8)
        setReady(true);
    }
    check();
    content.addEventListener("scroll", check);
    const observer = new ResizeObserver(check);
    observer.observe(content);
    return () => {
      content.removeEventListener("scroll", check);
      observer.disconnect();
      dialog.close();
    };
  }, []);

  async function consent() {
    if (!ready || busy) return;
    setBusy(true);
    setFailed("");
    event.current ??= {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    };
    try {
      await requestStudy(user, { action: "consent", ...event.current });
      accept(event.current);
    } catch (error) {
      const pending =
        error instanceof Error && error.message.startsWith("sheets-")
          ? error.message
          : "connection";
      const { id, timestamp } = event.current;
      try {
        await requestStudy(user, { action: "backupConsent", id, timestamp });
        accept({ id, timestamp, pending });
      } catch {
        setFailed(
          "Consent could not be saved. Retry or contact the study team (" +
            pending +
            ", Firestore).",
        );
        setBusy(false);
      }
    }
  }

  return (
    <dialog
      className={styles.dialog}
      ref={modal}
      aria-labelledby="consent-title"
      onCancel={(e) => e.preventDefault()}
    >
      <h1 id="consent-title">Instructions &amp; Consent</h1>
      <div
        ref={body}
        tabIndex={0}
        role="region"
        aria-label="Study information"
        className={styles.copy}
      >
        <strong>{copy[0]}</strong>
        <h2>{copy[1]}</h2>
        <p>{copy[2]}</p>
        <p>{copy[3]}</p>
        <p className={styles.caution}>{copy[4]}</p>
        <h2>{copy[5]}</h2>
        <ol>
          {copy.slice(6, 10).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
        <h2>{copy[10]}</h2>
        <ul>
          {copy.slice(11).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
      <footer>
        <span role="status">
          {failed
            ? failed
            : ready
              ? "Participation is voluntary."
              : "Scroll to the end to enable consent."}
        </span>
        <button
          className={styles.primary}
          disabled={!ready || busy}
          onClick={consent}
        >
          {busy ? "Saving…" : "I Consent"}
        </button>
      </footer>
    </dialog>
  );
}

function Demographics() {
  return (
    <>
      <label>
        Name <small>(optional)</small>
        <input name="name" autoComplete="name" maxLength={100} />
      </label>
      <div className={styles.pair}>
        <label>
          Age group
          <select name="age" required defaultValue="">
            <option value="" disabled>
              Select age
            </option>
            {ages.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label>
          Sex
          <select name="sex" required defaultValue="">
            <option value="" disabled>
              Select sex
            </option>
            {sexes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}

export function Onboarding({
  children,
}: {
  children: (p: Participant) => React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [consent, accept] = useState<ConsentEvent | null>(null);
  const [signup, setSignup] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const pending = useRef<Profile | null>(null);

  useEffect(() => {
    const services = getFirebaseServices();
    if (!services) {
      setError("Study unavailable. Firebase configuration is missing.");
      return;
    }
    let active = true;
    let unsubscribe = () => {};
    setPersistence(services.auth, browserSessionPersistence)
      .then(() => {
        if (!active) return;
        unsubscribe = onAuthStateChanged(services.auth, async (current) => {
          setProfile(null);
          accept(null);
          setError("");
          setUser(current?.email ? current : null);
          const draft = pending.current;
          pending.current = null;
          if (current?.email) {
            setBusy(true);
            try {
              const saved = (await requestStudy(current, { action: "profile" }))
                .profile;
              if (!saved && draft)
                await requestStudy(current, {
                  action: "register",
                  profile: draft,
                });
              if (active && services.auth.currentUser === current)
                setProfile(saved || draft);
            } catch {
              setError("Could not load your profile. Reload to retry.");
            }
          }
          if (active) setBusy(false);
        });
      })
      .catch(() => setError("Allow session storage and reload to sign in."));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const auth = getFirebaseServices()?.auth;
    if (!auth || busy) return;
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "");
    const draft = {
      name: value("name").trim(),
      age: value("age"),
      sex: value("sex"),
    };
    try {
      if (user) {
        await requestStudy(user, { action: "register", profile: draft });
        setProfile(draft);
        setBusy(false);
      } else if (signup) {
        pending.current = draft;
        await createUserWithEmailAndPassword(
          auth,
          value("email").trim(),
          value("password"),
        );
      } else {
        await signInWithEmailAndPassword(
          auth,
          value("email").trim(),
          value("password"),
        );
      }
    } catch {
      pending.current = null;
      setBusy(false);
      setError(
        user
          ? "Could not save details. Reload to retry."
          : signup
            ? "Could not create account. Check your details or log in if already registered."
            : "Login failed. Check your email and password.",
      );
    }
  }

  if (user && profile && !ages.includes(profile.age)) {
    return (
      <main className={styles.shell}>
        <section className={styles.card}>
          <h2>Participants must be 15 or older</h2>
          <p>Your saved age group is below the study’s minimum age.</p>
          <button className={styles.link} onClick={() => signOut(getFirebaseServices()!.auth)}>Sign out</button>
        </section>
      </main>
    );
  }

  if (user && profile)
    return consent ? (
      children({ user, profile, consent })
    ) : (
      <Consent user={user} accept={accept} />
    );

  return (
    <main className={styles.shell}>
      <section className={styles.intro}>
        <div className={styles.emblem} aria-hidden="true" />
        <div>
          <h1>{STUDY_TITLE}</h1>
          <p>Watch seven colors as the wheel speeds up.</p>
        </div>
      </section>
      <section className={styles.card}>
        <h2>
          {user
            ? "Participant details"
            : signup
              ? "Create an account"
              : "Welcome back"}
        </h2>
        <p>{user ? user.email : "For participants aged 15 and above."}</p>
        <form onSubmit={submit}>
          {(signup || user) && <Demographics />}
          {!user && (
            <>
              <label>
                Email
                <input
                  name="email"
                  required
                  type="email"
                  pattern=".+@.+[.].+"
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  required
                  type="password"
                  minLength={signup ? 8 : 1}
                  placeholder={signup ? "At least 8 characters" : ""}
                  autoComplete={signup ? "new-password" : "current-password"}
                />
              </label>
            </>
          )}
          {error && <span role="alert">{error}</span>}
          <button className={styles.primary} disabled={busy}>
            {user ? "Continue" : signup ? "Sign up" : "Log in"}
          </button>
        </form>
        {user ? (
          <button
            className={styles.link}
            onClick={() => signOut(getFirebaseServices()!.auth)}
          >
            Sign out
          </button>
        ) : (
          <>
            <button
              className={styles.google}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const result = await signInWithGoogle();
                if (!result.ok) {
                  setError(result.message);
                  setBusy(false);
                }
              }}
            >
              Continue with Google
            </button>
            <div className={styles.switch}>
              {signup ? "Already registered?" : "New participant?"}{" "}
              <button
                className={styles.link}
                disabled={busy}
                onClick={() => {
                  setSignup(!signup);
                  setError("");
                }}
              >
                {signup ? "Log in" : "Sign up"}
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
