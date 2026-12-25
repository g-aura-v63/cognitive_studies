export const START_RPM = 8;
export const MIN_RPM = 0;
export const MAX_RPM = 550;
export const RAMP_UP_END_SECONDS = 60;
export const RAMP_DOWN_DURATION_SECONDS = 60;
export const TOTAL_DURATION_SECONDS = RAMP_UP_END_SECONDS + RAMP_DOWN_DURATION_SECONDS;
export const RAMP_UP_RPM_PER_SECOND = (MAX_RPM - START_RPM) / RAMP_UP_END_SECONDS;
export const RAMP_DOWN_RPM_PER_SECOND = (MAX_RPM - MIN_RPM) / RAMP_DOWN_DURATION_SECONDS;

export const DEGREES_PER_RPM_SECOND = 6;

export type WheelPhase = "ramp-up" | "ramp-down";
export type WheelStatus = "idle" | "running" | "paused" | "finished";

export interface TimingSnapshot {
  status: WheelStatus;
  elapsedSeconds: number;
  angleDegrees: number;
  rpm: number;
  displayRpm: number;
  phase: WheelPhase;
  lastTimestampMs: number | null;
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

export function getPhase(elapsedSeconds: number): WheelPhase {
  const t = clampElapsed(elapsedSeconds);
  return t <= RAMP_UP_END_SECONDS ? "ramp-up" : "ramp-down";
}

export function getPhaseLabel(phase: WheelPhase): string {
  return phase === "ramp-up" ? "Ramp up" : "Ramp down";
}

export function getRpm(elapsedSeconds: number): number {
  const t = clampElapsed(elapsedSeconds);
  if (t <= RAMP_UP_END_SECONDS) {
    return Math.min(MAX_RPM, START_RPM + ((MAX_RPM - START_RPM) * t) / RAMP_UP_END_SECONDS);
  }
  return Math.max(
    MIN_RPM,
    MAX_RPM - ((MAX_RPM - MIN_RPM) * (t - RAMP_UP_END_SECONDS)) / RAMP_DOWN_DURATION_SECONDS
  );
}

export function getDisplayRpm(elapsedSeconds: number): number {
  return Math.round(getRpm(elapsedSeconds));
}

export function normalizeAngle(angleDegrees: number): number {
  const normalized = angleDegrees % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

export function createInitialTiming(): TimingSnapshot {
  return {
    status: "idle",
    elapsedSeconds: 0,
    angleDegrees: 0,
    rpm: START_RPM,
    displayRpm: START_RPM,
    phase: "ramp-up",
    lastTimestampMs: null,
  };
}

export function startTiming(nowMs: number): TimingSnapshot {
  return {
    status: "running",
    elapsedSeconds: 0,
    angleDegrees: 0,
    rpm: START_RPM,
    displayRpm: START_RPM,
    phase: "ramp-up",
    lastTimestampMs: nowMs,
  };
}

export function advanceTiming(snapshot: TimingSnapshot, nowMs: number): TimingSnapshot {
  if (snapshot.status !== "running") {
    return snapshot;
  }

  if (snapshot.lastTimestampMs === null) {
    return {
      ...snapshot,
      lastTimestampMs: nowMs,
    };
  }

  const rawDeltaSeconds = (nowMs - snapshot.lastTimestampMs) / 1000;
  const maxRemainingSeconds = Math.max(0, TOTAL_DURATION_SECONDS - snapshot.elapsedSeconds);
  const deltaSeconds = rawDeltaSeconds <= 0 ? 0 : Math.min(rawDeltaSeconds, maxRemainingSeconds);
  const nextElapsedSeconds = clampElapsed(snapshot.elapsedSeconds + deltaSeconds);
  const isFinished = nextElapsedSeconds >= TOTAL_DURATION_SECONDS;
  const finalRpm = isFinished ? MIN_RPM : getRpm(nextElapsedSeconds);
  const nextAngleDegrees = normalizeAngle(
    snapshot.angleDegrees + finalRpm * DEGREES_PER_RPM_SECOND * deltaSeconds
  );

  return {
    status: isFinished ? "finished" : "running",
    elapsedSeconds: nextElapsedSeconds,
    angleDegrees: nextAngleDegrees,
    rpm: finalRpm,
    displayRpm: Math.round(finalRpm),
    phase: isFinished ? "ramp-down" : getPhase(nextElapsedSeconds),
    lastTimestampMs: isFinished ? null : nowMs,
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
    lastTimestampMs: null,
  };
}

export function resumeTiming(snapshot: TimingSnapshot, nowMs: number): TimingSnapshot {
  if (snapshot.status !== "paused") {
    return snapshot;
  }
  return {
    ...snapshot,
    status: "running",
    lastTimestampMs: nowMs,
  };
}
