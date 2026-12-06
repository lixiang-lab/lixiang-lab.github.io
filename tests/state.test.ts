import { expect, it } from "vitest";
import { Blend, slower, durations } from "../src/scene/state";
it("reverses a moving transition at the exact current pose", () => {
  const blend = new Blend(0);
  blend.move(1, 100, 1600);
  const value = blend.at(700);
  blend.move(0, 700, 1600);
  expect(blend.at(700)).toBe(value);
  expect(blend.at(2400)).toBe(0);
  expect(blend.active(2400)).toBe(false);
});
it("degrades through four explicit tiers", () => {
  expect([slower("cinematic"), slower("high"), slower("balanced")]).toEqual([
    "high",
    "balanced",
    "static",
  ]);
  expect(Object.keys(durations)).toHaveLength(5);
});
