"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  advanceTiming,
  createInitialTiming,
  pauseTiming,
  resumeTiming,
  startTiming,
  type TimingSnapshot,
  TOTAL_DURATION_SECONDS,
} from "@/lib/speedProfile";
export type PauseReason = "manual" | "auto" | null;

export interface WheelAnimationState {
  snapshot: TimingSnapshot;
  pauseReason: PauseReason;
  start: () => void;
  pause: (timeStamp?: number) => void;
  frameIntervalMs: number | null;
  resume: () => void;
  restart: () => void;
}

function isEditableOrActiveButton(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  if (target.closest("input, textarea, select, a, [contenteditable='true']")) {
    return true;
  }
  const button = target.closest("button");
  if (button && !(button as HTMLButtonElement).disabled) {
    return true;
  }
  return false;
}

export function useWheelAnimation(
  onRecord: (rpm: number, seconds: number) => void,
): WheelAnimationState {
  const [snapshot, setSnapshot] = useState<TimingSnapshot>(() =>
    createInitialTiming(),
  );
  const [pauseReason, setPauseReason] = useState<PauseReason>(null);
  // Keep the current segment's anchor independent of the throttled UI.
  const timingRef = useRef<TimingSnapshot>(snapshot);
  const [frameIntervalMs, setFrameIntervalMs] = useState<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const intervals = useRef<number[]>([]);
  const previousFrame = useRef<number | null>(null);
  const intervalIndex = useRef(0);

  const reportCadence = useCallback(() => {
    const samples = intervals.current.slice().sort((a, b) => a - b);
    setFrameIntervalMs(
      samples.length >= 12 ? samples[Math.floor(samples.length / 2)] : null,
    );
  }, []);

  const cancelFrame = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const commitTiming = useCallback((next: TimingSnapshot) => {
    timingRef.current = next;
    setSnapshot(next);
  }, []);

  const scheduleNextFrame = useCallback(() => {
    previousFrame.current = null;
    intervals.current = [];
    intervalIndex.current = 0;
    setFrameIntervalMs(null);
    let lastReadout = -1;
    const tick = (nowMs: number) => {
      const anchor = timingRef.current;
      if (anchor.startTimestampMs === null) return;
      const last = previousFrame.current;
      if (last !== null && nowMs > last) {
        intervals.current[intervalIndex.current++ % 120] = nowMs - last;
      }
      previousFrame.current = nowMs;

      // Rotation runs on the document timeline. Only refresh the text and
      // progress bar when the displayed tenth of a second changes.
      const elapsedMs = nowMs - anchor.startTimestampMs;
      if (elapsedMs >= TOTAL_DURATION_SECONDS * 1000) {
        rafIdRef.current = null;
        commitTiming(advanceTiming(anchor, nowMs));
        reportCadence();
        return;
      }
      const tenth = Math.round(elapsedMs / 100);
      if (tenth !== lastReadout) {
        setSnapshot(advanceTiming(anchor, nowMs));
        lastReadout = tenth;
      }
      rafIdRef.current = window.requestAnimationFrame(tick);
    };
    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [commitTiming, reportCadence]);

  const startFromBeginning = useCallback(() => {
    cancelFrame();
    const next = startTiming(performance.now());
    setPauseReason(null);
    commitTiming(next);
    scheduleNextFrame();
  }, [cancelFrame, commitTiming, scheduleNextFrame]);

  const start = useCallback(() => {
    if (timingRef.current.status !== "idle") {
      return;
    }
    startFromBeginning();
  }, [startFromBeginning]);

  const restart = useCallback(() => {
    if (timingRef.current.status === "idle") {
      return;
    }
    startFromBeginning();
  }, [startFromBeginning]);

  const pauseWithReason = useCallback(
    (reason: Exclude<PauseReason, null>, timeStamp?: number) => {
      const current = timingRef.current;
      if (current.status !== "running") {
        return;
      }
      cancelFrame();
      // Use the input event time even if the main thread was busy.
      const now = performance.now();
      const sampleTime =
        timeStamp && timeStamp > 0 && timeStamp <= now ? timeStamp : now;
      const next = pauseTiming(current, sampleTime);
      reportCadence();
      commitTiming(next);
      if (next.status === "paused") {
        setPauseReason(reason);
        if (reason === "manual") onRecord(next.rpm, next.elapsedSeconds);
      } else if (next.status === "finished") {
        setPauseReason(null);
      }
    },
    [cancelFrame, commitTiming, onRecord, reportCadence],
  );

  const pause = useCallback(
    (timeStamp?: number) => {
      pauseWithReason("manual", timeStamp);
    },
    [pauseWithReason],
  );

  const resume = useCallback(() => {
    const current = timingRef.current;
    if (current.status !== "paused") {
      return;
    }
    const next = resumeTiming(current, performance.now());
    setPauseReason(null);
    commitTiming(next);
    scheduleNextFrame();
  }, [commitTiming, scheduleNextFrame]);

  useEffect(() => cancelFrame, [cancelFrame]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && timingRef.current.status === "running") {
        pauseWithReason("auto");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [pauseWithReason]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.key !== " ") {
        return;
      }
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isEditableOrActiveButton(event.target)) {
        return;
      }

      const status = timingRef.current.status;
      if (status === "running") {
        event.preventDefault();
        pauseWithReason("manual", event.timeStamp);
      } else if (status === "paused") {
        event.preventDefault();
        resume();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [pauseWithReason, resume]);

  return {
    snapshot,
    pauseReason,
    frameIntervalMs,
    start,
    pause,
    resume,
    restart,
  };
}
