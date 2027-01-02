export const START_RPM = 55;
export const MIN_RPM = START_RPM;
export const MAX_RPM = 550;
export const TOTAL_DURATION_SECONDS = 60;
export const RPM_PER_SECOND = (MAX_RPM - START_RPM) / TOTAL_DURATION_SECONDS;
const DEGREES_PER_RPM_SECOND = 6;

export type WheelStatus = "idle" | "running" | "paused" | "finished";

export interface TimingSnapshot {
  status: WheelStatus;
  elapsedSeconds: number;
  angleDegrees: number;
  rpm: number;
  displayRpm: number;
  startTimestampMs: number | null;
}

export function clampElapsed(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
    return 0;
  }
  if (elapsedSeconds >= TOTAL_DURATION_SECONDS) {
    return TOTAL_DURATION_SECONDS;
  }
  return elapsedSeconds;
}

export function getRpm(elapsedSeconds: number): number {
  return START_RPM + RPM_PER_SECOND * clampElapsed(elapsedSeconds);
}

export function createInitialTiming(): TimingSnapshot {
  return {
    status: "idle",
    elapsedSeconds: 0,
    angleDegrees: 0,
    rpm: START_RPM,
    displayRpm: START_RPM,
    startTimestampMs: null,
  };
}

export function startTiming(nowMs: number): TimingSnapshot {
  return { ...createInitialTiming(), status: "running", startTimestampMs: nowMs };
}

export function advanceTiming(snapshot: TimingSnapshot, nowMs: number): TimingSnapshot {
  if (snapshot.status !== "running" || snapshot.startTimestampMs === null) {
    return snapshot;
  }

  const elapsedSeconds = clampElapsed((nowMs - snapshot.startTimestampMs) / 1000);
  if (elapsedSeconds <= snapshot.elapsedSeconds) return snapshot;

  const finished = elapsedSeconds >= TOTAL_DURATION_SECONDS;
  const rpm = getRpm(elapsedSeconds);
  // For constant acceleration, mean RPM over the run is the midpoint
  // of the starting and current speeds, independent of frame cadence.
  const meanRpm = (START_RPM + rpm) / 2;
  const angleDegrees = (meanRpm * DEGREES_PER_RPM_SECOND * elapsedSeconds) % 360;
  return {
    status: finished ? "finished" : "running",
    elapsedSeconds,
    angleDegrees,
    rpm,
    displayRpm: Math.round(rpm),
    startTimestampMs: finished ? null : snapshot.startTimestampMs,
  };
}

export function pauseTiming(snapshot: TimingSnapshot, nowMs?: number): TimingSnapshot {
  if (snapshot.status !== "running") {
    return snapshot;
  }
  const current = nowMs === undefined ? snapshot : advanceTiming(snapshot, nowMs);
  if (current.status === "finished") {
    return current;
  }
  return {
    ...current,
    status: "paused",
    startTimestampMs: null,
  };
}

export function resumeTiming(snapshot: TimingSnapshot, nowMs: number): TimingSnapshot {
  if (snapshot.status !== "paused") {
    return snapshot;
  }
  return {
    ...snapshot,
    status: "running",
    startTimestampMs: nowMs - snapshot.elapsedSeconds * 1000,
  };
}
