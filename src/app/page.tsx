"use client";

import { NewtonWheel } from "@/components/NewtonWheel";
import { RpmDisplay } from "@/components/RpmDisplay";
import { Controls } from "@/components/Controls";
import { ReadingsList } from "@/components/ReadingsList";
import { useWheelAnimation } from "@/hooks/useWheelAnimation";
import styles from "./page.module.css";

export default function HomePage() {
  const {
    snapshot,
    pauseReason,
    readings,
    readingsLoading,
    saveFailed,
    start,
    pause,
    resume,
    restart,
  } = useWheelAnimation();

  let statusMessage: string;
  let statusIsMuted = false;

  if (snapshot.status === "paused") {
    statusMessage =
      pauseReason === "auto"
        ? `Paused at ${snapshot.displayRpm} RPM (tab hidden)`
        : `Paused at ${snapshot.displayRpm} RPM`;
  } else if (snapshot.status === "finished") {
    statusMessage = `Finished at ${snapshot.displayRpm} RPM`;
  } else if (snapshot.status === "running") {
    statusMessage = "Running — press Space to pause";
    statusIsMuted = true;
  } else {
    statusMessage = "Ready — starts at 8 RPM and runs for 60 s";
    statusIsMuted = true;
  }

  const liveAnnouncement =
    snapshot.status === "paused" || snapshot.status === "finished"
      ? statusMessage
      : "";

  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-label="Newton's wheel simulation">
        <header className={styles.header}>
          <h1 className={styles.title}>Seven-Colour Newton&apos;s Wheel</h1>
          <p className={styles.subtitle}>8 to 550 RPM · 60 s linear</p>
        </header>

        <div className={styles.wheelSection}>
          <NewtonWheel angleDegrees={snapshot.angleDegrees} rpm={snapshot.rpm} />
        </div>

        <div className={styles.dock}>
          <RpmDisplay
            displayRpm={snapshot.displayRpm}
            elapsedSeconds={snapshot.elapsedSeconds}
            phase={snapshot.phase}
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
            {saveFailed ? (
              <span className={styles.saveWarning} role="status">
                Not saved
              </span>
            ) : null}
          </div>
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </span>
        </div>
      </section>

      <ReadingsList
        readings={readings}
        loading={readingsLoading}
        saveFailed={saveFailed}
      />
    </main>
  );
}
