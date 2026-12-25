import { describe, expect, it } from "vitest";
import {
  MAX_RPM,
  MIN_RPM,
  RAMP_DOWN_DURATION_SECONDS,
  RAMP_DOWN_RPM_PER_SECOND,
  RAMP_UP_END_SECONDS,
  RAMP_UP_RPM_PER_SECOND,
  START_RPM,
  TOTAL_DURATION_SECONDS,
  advanceTiming,
  clampElapsed,
  createInitialTiming,
  getDisplayRpm,
  getPhase,
  getPhaseLabel,
  getRpm,
  pauseTiming,
  resumeTiming,
  startTiming,
} from "./speedProfile";
import {
  BLUR_COPIES,
  MAX_WHITENESS,
  SECTOR_ANGLE_DEGREES,
  WHEEL_SECTORS,
  blendTowardWhite,
  getBlurArcDegrees,
  getCopyAlpha,
  getWhiteness,
} from "./colors";

describe("speedProfile", () => {
  it("ramps linearly from 8 to 550 RPM (0–60 s) then 550 to 0 RPM (60–120 s)", () => {
    expect(START_RPM).toBe(8);
    expect(MIN_RPM).toBe(0);
    expect(MAX_RPM).toBe(550);
    expect(RAMP_UP_END_SECONDS).toBe(60);
    expect(RAMP_DOWN_DURATION_SECONDS).toBe(60);
    expect(TOTAL_DURATION_SECONDS).toBe(120);
    expect(RAMP_UP_RPM_PER_SECOND).toBeCloseTo(542 / 60, 6);
    expect(RAMP_DOWN_RPM_PER_SECOND).toBeCloseTo(550 / 60, 6);

    // Ramp up (0–60 s)
    expect(getRpm(0)).toBe(8);
    expect(getRpm(15)).toBeCloseTo(143.5, 6);
    expect(getDisplayRpm(15)).toBe(144);
    expect(getRpm(30)).toBeCloseTo(279, 6);
    expect(getDisplayRpm(30)).toBe(279);
    expect(getRpm(45)).toBeCloseTo(414.5, 6);
    expect(getDisplayRpm(45)).toBe(415);
    expect(getRpm(60)).toBe(550);
    expect(getDisplayRpm(60)).toBe(550);

    // Ramp down (60–120 s)
    expect(getRpm(75)).toBeCloseTo(412.5, 6);
    expect(getDisplayRpm(75)).toBe(413);
    expect(getRpm(90)).toBeCloseTo(275, 6);
    expect(getDisplayRpm(90)).toBe(275);
    expect(getRpm(105)).toBeCloseTo(137.5, 6);
    expect(getDisplayRpm(105)).toBe(138);
    expect(getRpm(120)).toBe(0);
    expect(getDisplayRpm(120)).toBe(0);
  });

  it("uses unrounded RPM between whole seconds", () => {
    expect(getRpm(1)).toBeCloseTo(8 + 542 / 60, 6);
    expect(getRpm(1) % 1).not.toBe(0);
    expect(getRpm(61)).toBeCloseTo(550 - 550 / 60, 6);
    expect(getRpm(61) % 1).not.toBe(0);
  });

  it("clamps elapsed time to [0, 120] and RPM to [0, 550]", () => {
    expect(clampElapsed(-5)).toBe(0);
    expect(clampElapsed(Number.NaN)).toBe(0);
    expect(clampElapsed(60)).toBe(60);
    expect(clampElapsed(120.001)).toBe(TOTAL_DURATION_SECONDS);
    expect(clampElapsed(200)).toBe(TOTAL_DURATION_SECONDS);

    expect(getRpm(-10)).toBe(START_RPM);
    expect(getRpm(150)).toBe(MIN_RPM);
    expect(getDisplayRpm(999)).toBe(MIN_RPM);
  });

  it("reports the ramp-up and ramp-down phase labels", () => {
    expect(getPhase(0)).toBe("ramp-up");
    expect(getPhase(60)).toBe("ramp-up");
    expect(getPhase(60.001)).toBe("ramp-down");
    expect(getPhase(120)).toBe("ramp-down");
    expect(getPhaseLabel("ramp-up")).toBe("Ramp up");
    expect(getPhaseLabel("ramp-down")).toBe("Ramp down");
  });

  it("advances past 60 s peak into ramp-down and stops cleanly at 120 s (0 RPM)", () => {
    const started = startTiming(1000);
    expect(started.status).toBe("running");

    const step1 = advanceTiming(started, 2000);
    const expectedRpm1 = getRpm(1);
    expect(step1.elapsedSeconds).toBeCloseTo(1, 6);
    expect(step1.rpm).toBeCloseTo(expectedRpm1, 6);
    expect(step1.angleDegrees).toBeCloseTo(expectedRpm1 * 6 * 1, 6);

    const atPeak = advanceTiming(step1, 61000);
    expect(atPeak.status).toBe("running");
    expect(atPeak.elapsedSeconds).toBeCloseTo(60, 6);
    expect(atPeak.displayRpm).toBe(550);

    const stepFinish = advanceTiming(atPeak, 150000);
    expect(stepFinish.status).toBe("finished");
    expect(stepFinish.elapsedSeconds).toBe(TOTAL_DURATION_SECONDS);
    expect(stepFinish.rpm).toBe(MIN_RPM);
    expect(stepFinish.displayRpm).toBe(MIN_RPM);
    expect(stepFinish.lastTimestampMs).toBeNull();

    const afterFinish = advanceTiming(stepFinish, 155000);
    expect(afterFinish).toBe(stepFinish);
  });

  it("freezes on pause and resumes without jumping in time, RPM, or angle", () => {
    const initial = createInitialTiming();
    expect(initial.status).toBe("idle");

    const running = startTiming(0);
    const atTenSeconds = advanceTiming(running, 10000);
    const paused = pauseTiming(atTenSeconds);

    expect(paused.status).toBe("paused");
    expect(paused.elapsedSeconds).toBe(atTenSeconds.elapsedSeconds);
    expect(paused.rpm).toBe(atTenSeconds.rpm);
    expect(paused.displayRpm).toBe(atTenSeconds.displayRpm);
    expect(paused.angleDegrees).toBe(atTenSeconds.angleDegrees);
    expect(paused.lastTimestampMs).toBeNull();

    // Waiting 30 seconds while paused must not change anything.
    expect(advanceTiming(paused, 40000)).toBe(paused);

    const resumed = resumeTiming(paused, 40000);
    expect(resumed.status).toBe("running");
    expect(resumed.elapsedSeconds).toBe(paused.elapsedSeconds);
    expect(resumed.rpm).toBe(paused.rpm);
    expect(resumed.angleDegrees).toBe(paused.angleDegrees);

    // Same timestamp after resume produces zero jump.
    const sameMoment = advanceTiming(resumed, 40000);
    expect(sameMoment.elapsedSeconds).toBe(paused.elapsedSeconds);
    expect(sameMoment.angleDegrees).toBe(paused.angleDegrees);
    expect(sameMoment.rpm).toBe(paused.rpm);

    // 100 ms later advances by exactly 0.1 s.
    const shortlyAfter = advanceTiming(sameMoment, 40100);
    expect(shortlyAfter.elapsedSeconds).toBeCloseTo(10.1, 6);
  });

  it("advances to exact pause moment when nowMs is passed to pauseTiming", () => {
    const running = startTiming(1000);
    const paused = pauseTiming(running, 1250);
    expect(paused.status).toBe("paused");
    expect(paused.elapsedSeconds).toBeCloseTo(0.25, 6);
    expect(paused.lastTimestampMs).toBeNull();

    const finishedOnPause = pauseTiming(running, 125000);
    expect(finishedOnPause.status).toBe("finished");
    expect(finishedOnPause.elapsedSeconds).toBe(TOTAL_DURATION_SECONDS);
    expect(finishedOnPause.displayRpm).toBe(MIN_RPM);
  });
});

describe("colors and blur", () => {
  it("caps whiteness at 0.55 and keeps all seven sectors distinct at 550 RPM", () => {
    expect(WHEEL_SECTORS).toHaveLength(7);
    expect(getWhiteness(0)).toBe(0);
    expect(getWhiteness(550)).toBeCloseTo(MAX_WHITENESS, 6);
    expect(getWhiteness(900)).toBe(MAX_WHITENESS);

    const blendedAtMax = WHEEL_SECTORS.map((s) => blendTowardWhite(s.rgb, 550));
    const uniqueHexKeys = new Set(blendedAtMax.map((c) => `${c.r},${c.g},${c.b}`));
    expect(uniqueHexKeys.size).toBe(7);

    // Ensure no sector turns pure white.
    for (const color of blendedAtMax) {
      expect(color.r === 255 && color.g === 255 && color.b === 255).toBe(false);
    }
  });

  it("keeps blur arc narrower than one sector and uses equal-weight alphas", () => {
    expect(getBlurArcDegrees(8)).toBeCloseTo(0.8, 6);
    expect(getBlurArcDegrees(300)).toBe(30);
    expect(getBlurArcDegrees(550)).toBe(30);
    expect(getBlurArcDegrees(550)).toBeLessThan(SECTOR_ANGLE_DEGREES);

    expect(BLUR_COPIES).toBe(8);
    expect(getCopyAlpha(0)).toBe(1);
    expect(getCopyAlpha(1)).toBe(0.5);
    expect(getCopyAlpha(7)).toBe(0.125);
  });
});
