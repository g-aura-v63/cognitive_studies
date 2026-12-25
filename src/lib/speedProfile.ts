export const MIN_RPM = 8;
export const MAX_RPM = 550;
export const TOTAL_DURATION_SECONDS = 60;
export const RPM_PER_SECOND = (MAX_RPM - MIN_RPM) / TOTAL_DURATION_SECONDS;

export const DEGREES_PER_RPM_SECOND = 6;

export type WheelPhase = "linear";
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

export function getPhase(_elapsedSeconds?: number): WheelPhase {
  return "linear";
}

export function getPhaseLabel(_phase?: WheelPhase): string {
  return "Linear";
}

export function getRpm(elapsedSeconds: number): number {
  const t = clampElapsed(elapsedSeconds);
  return Math.min(MAX_RPM, MIN_RPM + ((MAX_RPM - MIN_RPM) * t) / TOTAL_DURATION_SECONDS);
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
    rpm: MIN_RPM,
    displayRpm: MIN_RPM,
    phase: "linear",
    lastTimestampMs: null,
  };
}

export function startTiming(nowMs: number): TimingSnapshot {
  return {
    status: "running",
    elapsedSeconds: 0,
    angleDegrees: 0,
    rpm: MIN_RPM,
    displayRpm: MIN_RPM,
    phase: "linear",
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
  const rpmAtNext = getRpm(nextElapsedSeconds);
  const isFinished = nextElapsedSeconds >= TOTAL_DURATION_SECONDS || rpmAtNext >= MAX_RPM;
  const finalRpm = isFinished ? MAX_RPM : rpmAtNext;
  const nextAngleDegrees = normalizeAngle(
    snapshot.angleDegrees + finalRpm * DEGREES_PER_RPM_SECOND * deltaSeconds
  );

  return {
    status: isFinished ? "finished" : "running",
    elapsedSeconds: nextElapsedSeconds,
    angleDegrees: nextAngleDegrees,
    rpm: finalRpm,
    displayRpm: Math.round(finalRpm),
    phase: "linear",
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
