"use client";

import { useLayoutEffect, useRef } from "react";
import { SECTOR_COLORS } from "@/lib/colors";
import {
  rotationDegrees,
  ROTATION_EASING,
  TOTAL_DURATION_SECONDS,
  type TimingSnapshot,
} from "@/lib/speedProfile";
import styles from "./ColorWheel.module.css";

interface ColorWheelProps {
  snapshot: TimingSnapshot;
}

const RIM_COLOR = "#3A3A3A";
const HUB_COLOR = "#1C1C1C";
const HUB_RING_COLOR = "#3E3E3E";
const HUB_PIN_COLOR = "#5A5A5A";

export function ColorWheel({ snapshot }: ColorWheelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { startTimestampMs, angleDegrees, displayRpm } = snapshot;

  // Paint the stimulus once at device resolution. Only the layer transform
  // changes during a trial, including when React is busy updating controls.
  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const container = containerRef.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const cssSize = Math.min(rect.width, rect.height);
      if (cssSize <= 0) return;
      const pixelSize = Math.round(cssSize * window.devicePixelRatio);
      canvas.width = canvas.height = pixelSize;
      const scale = pixelSize / cssSize;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const rimWidth = Math.max(2, Math.min(4, cssSize * 0.006));
      const wheelRadius = Math.max(10, cssSize / 2 - rimWidth - 1);
      const baseAngleRadians = -Math.PI / 2;

      // Each interval starts and ends with the same opaque color. Adjacent
      // stops share an offset, so the boundary is sharp at every speed.
      const sectors = ctx.createConicGradient(baseAngleRadians, cx, cy);
      SECTOR_COLORS.forEach((color, index) => {
        sectors.addColorStop(index / SECTOR_COLORS.length, color);
        sectors.addColorStop((index + 1) / SECTOR_COLORS.length, color);
      });
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
      ctx.fillStyle = sectors;
      ctx.fill();

      // Neutral rim and hub.
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius + rimWidth / 2, 0, Math.PI * 2);
      ctx.strokeStyle = RIM_COLOR;
      ctx.lineWidth = rimWidth;
      ctx.stroke();

      // Small neutral dark centre hub.
      const hubRadius = Math.max(10, wheelRadius * 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius, 0, Math.PI * 2);
      ctx.fillStyle = HUB_COLOR;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, rimWidth * 0.6);
      ctx.strokeStyle = HUB_RING_COLOR;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = HUB_PIN_COLOR;
      ctx.fill();
      ctx.restore();
    };

    updateCanvasSize();

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
    });
    resizeObserver.observe(container);

    let dprMediaQuery = window.matchMedia(
      `(resolution: ${window.devicePixelRatio}dppx)`,
    );
    const handleDprChange = () => {
      updateCanvasSize();
      dprMediaQuery.removeEventListener("change", handleDprChange);
      dprMediaQuery = window.matchMedia(
        `(resolution: ${window.devicePixelRatio}dppx)`,
      );
      dprMediaQuery.addEventListener("change", handleDprChange);
    };
    dprMediaQuery.addEventListener("change", handleDprChange);

    return () => {
      resizeObserver.disconnect();
      dprMediaQuery.removeEventListener("change", handleDprChange);
    };
  }, []);

  useLayoutEffect(() => {
    if (startTimestampMs === null) return;
    const canvas = canvasRef.current!;
    const duration = TOTAL_DURATION_SECONDS * 1000;
    const spin = canvas.animate(
      [
        { transform: "rotate(0deg)" },
        { transform: `rotate(${rotationDegrees(TOTAL_DURATION_SECONDS)}deg)` },
      ],
      { duration, easing: ROTATION_EASING, fill: "both" },
    );
    // The document timeline and performance.now share a time origin. Resume
    // from the same active-time anchor as the input and recording logic.
    spin.startTime = startTimestampMs;
    return () => spin.cancel();
  }, [startTimestampMs]);

  return (
    <div ref={containerRef} className={styles.wheelFrame}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        style={{
          transform:
            startTimestampMs === null
              ? `rotate(${angleDegrees}deg)`
              : undefined,
        }}
        role="img"
        aria-label={`Dynamic color wheel at ${displayRpm} RPM`}
      />
    </div>
  );
}
