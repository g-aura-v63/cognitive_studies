import { describe, expect, it } from "vitest";
import {
  RPM_PER_SECOND,
  advanceTiming,
  createInitialTiming,
  getRpm,
  pauseTiming,
  resumeTiming,
  startTiming,
} from "./speedProfile";
import { SECTOR_COLORS } from "./colors";

describe("60-second wheel trial", () => {
  it("uses the linear speed profile at and between checkpoints", () => {
    expect(createInitialTiming().rpm).toBe(55);
    expect(RPM_PER_SECOND).toBe(8.25);
    expect([0, 15, 30, 45, 60].map(getRpm)).toEqual([55, 178.75, 302.5, 426.25, 550]);
    expect(getRpm(0.25)).toBe(57.0625);
    expect(getRpm(-1)).toBe(55);
    expect(getRpm(61)).toBe(550);
  });

  it("integrates velocity exactly even with irregular or skipped frames", () => {
    const start = startTiming(1000);
    const direct = advanceTiming(start, 2000);
    expect(direct.angleDegrees).toBe(354.75);
    const stepped = [999, 1017, 1040, 1327, 1900, 2000].reduce(advanceTiming, start);
    expect(stepped).toEqual(direct);
  });

  it("stops at 302.5 turns even if the last frame is late", () => {
    const start = startTiming(1000);
    expect(advanceTiming(start, 60999).status).toBe("running");
    const end = advanceTiming(start, 61000);
    expect(end).toMatchObject({
      status: "finished", elapsedSeconds: 60, rpm: 550, angleDegrees: 180,
    });
    expect(advanceTiming(start, 66000)).toEqual(end);
    expect(advanceTiming(end, 70000)).toBe(end);
    expect(pauseTiming(start, 61000)).toEqual(end);
  });

  it("samples the exact pause instant and excludes time spent paused", () => {
    const start = startTiming(0);
    const paused = pauseTiming(advanceTiming(start, 9990), 10050);
    expect(paused.status).toBe("paused");
    expect(paused.elapsedSeconds).toBe(10.05);
    expect(paused.rpm).toBeCloseTo(137.9125);
    expect(advanceTiming(paused, 40050)).toBe(paused);
    const resumed = resumeTiming(paused, 40050);
    expect(advanceTiming(resumed, 40050).angleDegrees).toBe(paused.angleDegrees);
    expect(advanceTiming(resumed, 90000)).toEqual(advanceTiming(start, 60000));
  });

  it("defines seven distinct opaque sector colors", () => {
    expect(new Set(SECTOR_COLORS).size).toBe(7);
    for (const color of SECTOR_COLORS) expect(color).toMatch(/^#[A-F0-9]{6}$/);
  });
});
