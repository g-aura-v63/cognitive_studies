"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  advanceTiming,
  createInitialTiming,
  pauseTiming,
  resumeTiming,
  startTiming,
  type TimingSnapshot,
} from "@/lib/speedProfile";
export type PauseReason = "manual" | "auto" | null;

export interface WheelAnimationState {
  snapshot: TimingSnapshot;
  pauseReason: PauseReason;
  start: () => void;
  pause: () => void;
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
  const timingRef = useRef<TimingSnapshot>(snapshot);
  const rafIdRef = useRef<number | null>(null);
  const tickRef = useRef<(nowMs: number) => void>(() => {});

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
    cancelFrame();
    rafIdRef.current = window.requestAnimationFrame((nowMs) => {
      tickRef.current(nowMs);
    });
  }, [cancelFrame]);

  useEffect(() => {
    tickRef.current = (nowMs: number) => {
      rafIdRef.current = null;
      const current = timingRef.current;
      if (current.status !== "running") {
        return;
      }

      const next = advanceTiming(current, nowMs);
      commitTiming(next);

      if (next.status === "finished") {
        setPauseReason(null);
        return;
      }

      scheduleNextFrame();
    };
  }, [commitTiming, scheduleNextFrame]);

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
    (reason: Exclude<PauseReason, null>) => {
      const current = timingRef.current;
      if (current.status !== "running") {
        return;
      }
      cancelFrame();
      const next = pauseTiming(current, performance.now());
      commitTiming(next);
      if (next.status === "paused") {
        setPauseReason(reason);
        if (reason === "manual") onRecord(next.rpm, next.elapsedSeconds);
      } else if (next.status === "finished") {
        setPauseReason(null);
      }
    },
    [cancelFrame, commitTiming, onRecord],
  );

  const pause = useCallback(() => {
    pauseWithReason("manual");
  }, [pauseWithReason]);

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
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isEditableOrActiveButton(event.target)) {
        return;
      }

      const status = timingRef.current.status;
      if (status === "running") {
        event.preventDefault();
        pauseWithReason("manual");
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
    start,
    pause,
    resume,
    restart,
  };
}
