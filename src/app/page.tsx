"use client";

import { ColorWheel } from "@/components/ColorWheel";
import { RpmDisplay } from "@/components/RpmDisplay";
import { Controls } from "@/components/Controls";
import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "firebase/auth";
import { getFirebaseServices } from "@/lib/firebase/config";
import { Onboarding, type Participant } from "@/components/Onboarding";
import { STUDY_TITLE, requestStudy, type Entry } from "@/lib/study";
import { useWheelAnimation } from "@/hooks/useWheelAnimation";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <Onboarding>{(participant) => <Experiment {...participant} />}</Onboarding>
  );
}

type Reading = Entry & { state: "Saving…" | "Saved" | "Not saved" };

function Experiment({ user, profile, consent }: Participant) {
  const consentId = consent.id;
  const [pending, setPending] = useState(consent.pending);
  const syncing = useRef<Promise<void> | null>(null);
  const syncConsent = useCallback(() => {
    if (!pending) return Promise.resolve();
    syncing.current ??= requestStudy(user, {
      action: "consent",
      id: consentId,
      timestamp: consent.timestamp,
    })
      .then(() => setPending(undefined))
      .finally(() => {
        syncing.current = null;
      });
    return syncing.current;
  }, [pending, user, consentId, consent.timestamp]);

  useEffect(() => {
    if (!pending) return;
    const retry = () => {
      void syncConsent().catch(() => {});
    };
    const timer = window.setInterval(retry, 30000);
    window.addEventListener("online", retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", retry);
    };
  }, [pending, syncConsent]);
  const [readings, setReadings] = useState<Reading[]>([]);
  const save = useCallback(
    async (entry: Entry) => {
      function update(state: Reading["state"]) {
        setReadings((rows) =>
          rows.map((row) => (row.id === entry.id ? { ...row, state } : row)),
        );
      }
      update("Saving…");
      try {
        await syncConsent();
        await requestStudy(user, { ...entry, action: "record", consentId });
        update("Saved");
      } catch {
        update("Not saved");
      }
    },
    [user, consentId, syncConsent],
  );

  const record = useCallback(
    (rpm: number, seconds: number) => {
      const entry = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        rpm,
        seconds,
      };
      setReadings((rows) => [{ ...entry, state: "Saving…" }, ...rows]);
      void save(entry);
    },
    [save],
  );

  const { snapshot, pauseReason, frameIntervalMs, start, pause, resume, restart } =
    useWheelAnimation(record);
  const latest = readings[0];
  let statusMessage: string;
  let statusIsMuted = false;

  if (snapshot.status === "paused") {
    statusMessage =
      pauseReason === "auto"
        ? `Paused at ${snapshot.displayRpm} RPM (tab hidden)`
        : `White point · ${snapshot.rpm.toFixed(3)} RPM · ${snapshot.elapsedSeconds.toFixed(3)} s`;
  } else if (snapshot.status === "finished") {
    statusMessage = `Finished at ${snapshot.displayRpm} RPM`;
  } else if (snapshot.status === "running") {
    statusMessage = "Press Pause or Space when the whole wheel appears white.";
    statusIsMuted = true;
  } else {
    statusMessage =
      "Ready · 55 to 550 RPM in 60 seconds";
    statusIsMuted = true;
  }

  const liveAnnouncement =
    snapshot.status === "paused" || snapshot.status === "finished"
      ? statusMessage
      : "";

  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-label="Dynamic color wheel simulation">
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <h1 className={styles.title}>{STUDY_TITLE}</h1>
          </div>
          <p className={styles.subtitle}>55 → 550 RPM · 60 s</p>
          <button
            className={styles.button}
            title={profile.name || user.email || ""}
            onClick={() => signOut(getFirebaseServices()!.auth)}
          >
            Sign out
          </button>
        </header>

        {pending && (
          <div role="alert">
            Consent saved in Firebase. Sheets sync pending ({pending}).
            <button
              className={styles.button}
              onClick={() => void syncConsent().catch(() => {})}
            >
              Retry sync
            </button>
          </div>
        )}
        <div className={styles.wheelSection}>
          <ColorWheel snapshot={snapshot} />
        </div>

        <div className={styles.dock}>
          <RpmDisplay
            displayRpm={snapshot.displayRpm}
            elapsedSeconds={snapshot.elapsedSeconds}
            status={snapshot.status}
          />
          <Controls
            status={snapshot.status}
            onStart={start}
            onPause={pause}
            onResume={resume}
            onRestart={restart}
          />
          <div className={styles.statusBar}>
            <p
              className={
                statusIsMuted
                  ? `${styles.statusText} ${styles.statusMuted}`
                  : styles.statusText
              }
            >
              {statusMessage}
            </p>
            {latest && <span role="status">{latest.state}</span>}
          </div>
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </span>
        </div>
      </section>

      <section className={styles.readingsPanel}>
        <h2 className={styles.readingsTitle}>
          White points this session · {readings.length}
        </h2>
        {frameIntervalMs && (
          <p className={styles.readingsEmpty}>
            Recent browser timing · {Math.round(1000 / frameIntervalMs)} Hz ·{" "}
            {(snapshot.rpm * 6 * frameIntervalMs / 1000).toFixed(1)}° per frame at {snapshot.displayRpm} RPM
          </p>
        )}
        {!latest ? (
          <p className={styles.readingsEmpty}>
            Pause to record a white point. Restart for a new trial.
          </p>
        ) : (
          <table className={styles.readingsTable}>
            <thead>
              <tr>
                <th>RPM</th>
                <th>Time</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {readings.map((row) => (
                <tr key={row.id}>
                  <td>{row.rpm.toFixed(3)}</td>
                  <td>{row.seconds.toFixed(3)} s</td>
                  <td>
                    {row.state}{" "}
                    {row.state === "Not saved" && (
                      <button
                        className={styles.button}
                        onClick={() => save(row)}
                      >
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
