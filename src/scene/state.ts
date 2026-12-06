export type Tier = "cinematic" | "high" | "balanced" | "static";
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
export class Blend {
  from: number;
  to: number;
  start = 0;
  duration = 1;
  constructor(value: number) {
    this.from = value;
    this.to = value;
  }
  at(time: number) {
    return (
      this.from +
      (this.to - this.from) * smooth((time - this.start) / this.duration)
    );
  }
  move(value: number, time: number, duration: number) {
    this.from = this.at(time);
    this.to = value;
    this.start = time;
    this.duration = Math.max(1, Math.abs(this.to - this.from) * duration);
  }
  active(t: number) {
    return this.from !== this.to && t < this.start + this.duration;
  }
}
export const durations: Record<string, [number, number]> = {
  lamp: [1600, 2000],
  newspaper: [1400, 2300],
  clock: [2800, 3100],
  book: [1800, 3000],
  seal: [1350, 2150],
};
export function slower(tier: Tier): Tier {
  return tier === "cinematic"
    ? "high"
    : tier === "high"
      ? "balanced"
      : "static";
}
