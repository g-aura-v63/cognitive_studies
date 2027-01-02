"use client";

import { useCallback, useEffect, useRef } from "react";
import { SECTOR_COLORS } from "@/lib/colors";
import styles from "./ColorWheel.module.css";

interface ColorWheelProps {
  angleDegrees: number;
  rpm: number;
}

const RIM_COLOR = "#3A3A3A";
const HUB_COLOR = "#1C1C1C";
const HUB_RING_COLOR = "#3E3E3E";
const HUB_PIN_COLOR = "#5A5A5A";

export function ColorWheel({ angleDegrees, rpm }: ColorWheelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ cssSize: number; dpr: number }>({ cssSize: 0, dpr: 1 });
  const latestAngleRef = useRef<number>(angleDegrees);

  const draw = useCallback((targetAngleDegrees: number) => {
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
    const baseAngleRadians = (targetAngleDegrees * Math.PI) / 180 - Math.PI / 2;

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
      draw(latestAngleRef.current);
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
    latestAngleRef.current = angleDegrees;
    draw(angleDegrees);
  }, [angleDegrees, draw]);

  return (
    <div ref={containerRef} className={styles.wheelFrame}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={`Dynamic color wheel at ${Math.round(rpm)} RPM`}
      />
    </div>
  );
}