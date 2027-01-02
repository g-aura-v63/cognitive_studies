"use client";

import {
  TOTAL_DURATION_SECONDS,
  type WheelStatus,
} from "@/lib/speedProfile";
import styles from "@/app/page.module.css";

interface RpmDisplayProps {
  displayRpm: number;
  elapsedSeconds: number;
  status: WheelStatus;
}

export function RpmDisplay({
  displayRpm,
  elapsedSeconds,
  status,
}: RpmDisplayProps) {
  const clampedElapsed = Math.min(TOTAL_DURATION_SECONDS, Math.max(0, elapsedSeconds));
  const progressPercent = (clampedElapsed / TOTAL_DURATION_SECONDS) * 100;
  const labels = { idle: "Ready", running: "Accelerating", paused: "Paused", finished: "Complete" };
  const roundedForAria = Number(clampedElapsed.toFixed(1));

  return (
    <div className={styles.readout}>
      <div className={styles.rpmRow}>
        <div className={styles.rpmGroup} aria-label={`${displayRpm} revolutions per minute`}>
          <span className={styles.rpmValue}>{displayRpm}</span>
          <span className={styles.rpmUnit}>RPM</span>
        </div>
        <span className={styles.phaseBadge}>
          {labels[status]}
        </span>
      </div>

      <div className={styles.progressSection}>
        <div className={styles.progressMeta}>
          <span className={styles.elapsed}>
            Time: {clampedElapsed.toFixed(1)} s / {TOTAL_DURATION_SECONDS} s
          </span>
        </div>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-label="Run progress"
          aria-valuemin={0}
          aria-valuemax={TOTAL_DURATION_SECONDS}
          aria-valuenow={roundedForAria}
          aria-valuetext={`${clampedElapsed.toFixed(1)} of ${TOTAL_DURATION_SECONDS} seconds`}
        >
          <div
            className={styles.progressFill}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
