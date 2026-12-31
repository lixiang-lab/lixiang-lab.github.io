import { expect, it } from "vitest";
import { advanceFrame, Blend, slower } from "../src/scene/state";
it("spreads a stalled frame across later draws without drifting at normal cadence", () => {
  // An input can be newer than the timestamp of the first rAF callback.
  expect(advanceFrame(100, 98, 16, 66)).toBe(100);
  expect(advanceFrame(100, 116, 16, 66)).toBe(116);
  for (const cap of [46, 66]) {
    let shown = advanceFrame(116, 228, 112, cap);
    expect(shown).toBe(116 + cap);
    for (let now = 244; now <= 628; now += 16) {
      const next = advanceFrame(shown, now, 16, cap);
      expect(next).toBeGreaterThan(shown);
      expect(next - shown).toBeLessThan(20);
      expect(next).toBeLessThanOrEqual(now);
      shown = next;
    }
    expect(shown).toBe(628);
  }
});
it("reverses a moving transition at the exact current pose", () => {
  const blend = new Blend(0);
  blend.move(1, 100, 1600);
  const value = blend.at(700);
  blend.move(0, 700, 1600);
  expect(blend.at(700)).toBe(value);
  expect(blend.at(2400)).toBe(0);
  expect(blend.active(2400)).toBe(false);
});
it("keeps the live scene at the lowest rendering budget", () => {
  expect([slower("cinematic"), slower("high"), slower("balanced")]).toEqual([
    "high",
    "balanced",
    "balanced",
  ]);
});
