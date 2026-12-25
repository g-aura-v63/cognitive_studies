"use client";

import type { ReadingRecord } from "@/lib/firebase/readings";
import styles from "@/app/page.module.css";

interface ReadingsListProps {
  readings: ReadingRecord[];
  loading: boolean;
  saveFailed: boolean;
}

function formatTimestamp(date: Date | null): string {
  if (!date) {
    return "Just now";
  }
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function ReadingsList({ readings, loading, saveFailed }: ReadingsListProps) {
  return (
    <section className={styles.readingsPanel} aria-labelledby="readings-heading">
      <div className={styles.readingsHeader}>
        <h2 id="readings-heading" className={styles.readingsTitle}>
          Recent readings
        </h2>
        <span className={styles.readingsMeta}>
          {saveFailed ? "Not saved" : "Last 10 events"}
        </span>
      </div>

      {loading ? (
        <p className={styles.readingsEmpty}>Loading saved readings…</p>
      ) : readings.length === 0 ? (
        <p className={styles.readingsEmpty}>
          Pause or finish a run to record a reading.
        </p>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.readingsTable}>
            <thead>
              <tr>
                <th scope="col">RPM</th>
                <th scope="col">Elapsed</th>
                <th scope="col">Event</th>
                <th scope="col" className={styles.alignRight}>
                  Recorded
                </th>
              </tr>
            </thead>
            <tbody>
              {readings.map((reading) => (
                <tr key={reading.id}>
                  <td className={styles.numCell}>{reading.rpm} RPM</td>
                  <td className={styles.numCell}>
                    {reading.elapsedSeconds.toFixed(1)} s
                  </td>
                  <td className={styles.eventCell}>
                    {reading.event === "complete" ? "Complete" : "Pause"}
                  </td>
                  <td className={styles.timeCell}>
                    {formatTimestamp(reading.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
