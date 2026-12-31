export type Tier = "cinematic" | "high" | "balanced";
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
// Follow the presentation clock on ordinary frames. After a stall, spend
// at most one fifth of each new frame catching up to the original end time.
export function advanceFrame(shown: number, now: number, dt: number, limit: number) {
  return shown + Math.min(Math.max(0, now - shown), dt * 1.2, limit);
}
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
  move(value: number, time: number, duration: number | ((distance: number) => number)) {
    this.from = this.at(time);
    this.to = value;
    this.start = time;
    const distance = Math.abs(this.to - this.from);
    this.duration = Math.max(1, typeof duration === "number" ? distance * duration : duration(distance));
  }
  restart(time: number, duration: number) {
    this.from = 0;
    this.to = 1;
    this.start = time;
    this.duration = duration;
  }
  active(t: number) {
    return this.from !== this.to && t < this.start + this.duration;
  }
}
export function slower(tier: Tier): Tier {
  return tier === "cinematic" ? "high" : "balanced";
}
