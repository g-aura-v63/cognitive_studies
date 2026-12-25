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
import {
  RECENT_READINGS_LIMIT,
  fetchRecentReadings,
  saveReading,
  type ReadingEvent,
  type ReadingRecord,
} from "@/lib/firebase/readings";

export type PauseReason = "manual" | "auto" | null;

export interface WheelAnimationState {
  snapshot: TimingSnapshot;
  pauseReason: PauseReason;
  readings: ReadingRecord[];
  readingsLoading: boolean;
  saveFailed: boolean;
  start: () => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  refreshReadings: () => void;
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

export function useWheelAnimation(): WheelAnimationState {
  const [snapshot, setSnapshot] = useState<TimingSnapshot>(() => createInitialTiming());
  const [pauseReason, setPauseReason] = useState<PauseReason>(null);
  const [readings, setReadings] = useState<ReadingRecord[]>([]);
  const [readingsLoading, setReadingsLoading] = useState<boolean>(true);
  const [saveFailed, setSaveFailed] = useState<boolean>(false);

  const timingRef = useRef<TimingSnapshot>(snapshot);
  const rafIdRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);
  const tickRef = useRef<(nowMs: number) => void>(() => {});

  const cancelFrame = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const persistReading = useCallback((rpm: number, elapsedSeconds: number, event: ReadingEvent) => {
    void saveReading({ rpm, elapsedSeconds, event }).then((result) => {
      if (!mountedRef.current) {
        return;
      }
      if (result.ok) {
        setSaveFailed(false);
        setReadings((prev) => {
          const withoutDuplicate = prev.filter((item) => item.id !== result.reading.id);
          return [result.reading, ...withoutDuplicate].slice(0, RECENT_READINGS_LIMIT);
        });
      } else {
        setSaveFailed(true);
      }
    });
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
        persistReading(next.displayRpm, next.elapsedSeconds, "complete");
        return;
      }

      scheduleNextFrame();
    };
  }, [commitTiming, persistReading, scheduleNextFrame]);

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
      const next = pauseTiming(current);
      commitTiming(next);
      if (next.status === "paused") {
        setPauseReason(reason);
        persistReading(next.displayRpm, next.elapsedSeconds, "pause");
      } else if (next.status === "finished") {
        setPauseReason(null);
        persistReading(next.displayRpm, next.elapsedSeconds, "complete");
      }
    },
    [cancelFrame, commitTiming, persistReading]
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

  const refreshReadings = useCallback(() => {
    setReadingsLoading(true);
    void fetchRecentReadings(RECENT_READINGS_LIMIT).then((result) => {
      if (!mountedRef.current) {
        return;
      }
      if (result.ok) {
        setReadings(result.readings);
        setSaveFailed(false);
      } else {
        setReadings([]);
      }
      setReadingsLoading(false);
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    refreshReadings();

    return () => {
      mountedRef.current = false;
      cancelFrame();
    };
  }, [cancelFrame, refreshReadings]);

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
    readings,
    readingsLoading,
    saveFailed,
    start,
    pause,
    resume,
    restart,
    refreshReadings,
  };
}
