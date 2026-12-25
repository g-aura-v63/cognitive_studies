"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  BLUR_COPIES,
  SECTOR_ANGLE_RADIANS,
  SECTOR_COUNT,
  getBlendedSectorColors,
  getBlurArcDegrees,
  getCopyAlpha,
} from "@/lib/colors";
import styles from "./NewtonWheel.module.css";

interface NewtonWheelProps {
  angleDegrees: number;
  rpm: number;
}

const RIM_COLOR = "#3A3A3A";
const HUB_COLOR = "#1C1C1C";
const HUB_RING_COLOR = "#3E3E3E";
const HUB_PIN_COLOR = "#5A5A5A";

export function NewtonWheel({ angleDegrees, rpm }: NewtonWheelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ cssSize: number; dpr: number }>({ cssSize: 0, dpr: 1 });
  const latestStateRef = useRef<{ angleDegrees: number; rpm: number }>({
    angleDegrees,
    rpm,
  });

  const draw = useCallback((targetAngleDegrees: number, targetRpm: number) => {
    const canvas = canvasRef.current;
    const { cssSize, dpr } = sizeRef.current;
    if (!canvas || cssSize <= 0) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const rimWidth = Math.max(2, Math.min(4, cssSize * 0.006));
    const wheelRadius = Math.max(10, cssSize / 2 - rimWidth - 1);
    const sectorFillRadius = wheelRadius + 2;

    const sectorColors = getBlendedSectorColors(targetRpm);
    const blurArcDegrees = getBlurArcDegrees(targetRpm);
    const blurArcRadians = (blurArcDegrees * Math.PI) / 180;
    const baseAngleRadians = (targetAngleDegrees * Math.PI) / 180 - Math.PI / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
    ctx.clip();

    // Average 8 rotated copies across blurArcDegrees with globalAlpha = 1 / (i + 1)
    // so every copy carries exact equal weight (1/8).
    for (let copyIndex = 0; copyIndex < BLUR_COPIES; copyIndex += 1) {
      const fraction = BLUR_COPIES > 1 ? copyIndex / (BLUR_COPIES - 1) : 0;
      const copyOffsetRadians = -blurArcRadians * fraction;
      const copyStartRadians = baseAngleRadians + copyOffsetRadians;

      ctx.globalAlpha = getCopyAlpha(copyIndex);

      for (let sectorIndex = 0; sectorIndex < SECTOR_COUNT; sectorIndex += 1) {
        const start = copyStartRadians + sectorIndex * SECTOR_ANGLE_RADIANS;
        // Slight radial overlap avoids hairline anti-aliased seams between adjacent wedges.
        const end = start + SECTOR_ANGLE_RADIANS + 0.001;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, sectorFillRadius, start, end);
        ctx.closePath();
        ctx.fillStyle = sectorColors[sectorIndex];
        ctx.fill();
      }
    }

    ctx.restore();

    // Neutral rim drawn sharply above the clipped sectors.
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
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return;
    }

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const cssSize = Math.floor(Math.min(rect.width, rect.height));
      if (cssSize <= 0) {
        return;
      }

      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const pixelSize = Math.round(cssSize * dpr);

      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }

      sizeRef.current = { cssSize, dpr };
      draw(latestStateRef.current.angleDegrees, latestStateRef.current.rpm);
    };

    updateCanvasSize();

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
    });
    resizeObserver.observe(container);
    window.addEventListener("resize", updateCanvasSize);

    let dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const handleDprChange = () => {
      updateCanvasSize();
      dprMediaQuery.removeEventListener("change", handleDprChange);
      dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      dprMediaQuery.addEventListener("change", handleDprChange);
    };
    dprMediaQuery.addEventListener("change", handleDprChange);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateCanvasSize);
      dprMediaQuery.removeEventListener("change", handleDprChange);
    };
  }, [draw]);

  useEffect(() => {
    latestStateRef.current = { angleDegrees, rpm };
    draw(angleDegrees, rpm);
  }, [angleDegrees, rpm, draw]);

  return (
    <div ref={containerRef} className={styles.wheelFrame}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={`Seven-colour Newton's wheel at ${Math.round(rpm)} RPM`}
      />
    </div>
  );
}
