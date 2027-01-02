"use client";

import type { WheelStatus } from "@/lib/speedProfile";
import styles from "@/app/page.module.css";

interface ControlsProps {
  status: WheelStatus;
  onStart: () => void;
  onPause: (timeStamp: number) => void;
  onResume: () => void;
  onRestart: () => void;
}

export function Controls({
  status,
  onStart,
  onPause,
  onResume,
  onRestart,
}: ControlsProps) {
  const startDisabled = status !== "idle";
  const pauseDisabled = status !== "running";
  const resumeDisabled = status !== "paused";
  const restartDisabled = status === "idle";
  const restartClassName =
    status === "finished"
      ? `${styles.button} ${styles.buttonPrimary}`
      : styles.button;

  return (
    <div className={styles.controlsArea}>
      <div className={styles.buttonRow} role="group" aria-label="Wheel controls">
        <button
          type="button"
          className={`${styles.button} ${styles.buttonPrimary}`}
          onClick={onStart}
          disabled={startDisabled}
          title="Start spinning at 55 RPM"
        >
          Start
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.buttonPrimary}`}
          aria-keyshortcuts="Space"
          onPointerDown={(event) => {
            if (event.isPrimary && event.button === 0) onPause(event.timeStamp);
          }}
          onKeyDown={(event) => {
            if (event.key === " " || event.key === "Enter") {
              event.preventDefault();
              if (!event.repeat) onPause(event.timeStamp);
            }
          }}
          onClick={(event) => onPause(event.timeStamp)}
          disabled={pauseDisabled}
        >
          Pause
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={onResume}
          disabled={resumeDisabled}
        >
          Resume
        </button>
        <button
          type="button"
          className={restartClassName}
          onClick={onRestart}
          disabled={restartDisabled}
          title="Restart from 55 RPM"
        >
          Restart
        </button>
      </div>
      <p className={styles.notice}>
        Contains spinning, changing colours. Avoid if you are sensitive to flashing light.
      </p>
    </div>
  );
}
