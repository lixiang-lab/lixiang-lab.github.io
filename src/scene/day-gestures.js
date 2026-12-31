const glide = "cubic-bezier(.4,0,.2,1)";
const drift = "cubic-bezier(.35,.04,.45,1)";
const settle = "cubic-bezier(.22,.72,.23,1)";

// A path and its moving tip use the same arc-length samples. All motion
// stays inside the drawing, independent of the heading's entry and exit.
export function animateDay(art, kind, play, pathSamples) {
  const at = selector => pathSamples(art.querySelector(selector));
  function ink(selector, start, duration) {
    const samples = at(selector);
    const fadeTrail = kind === "experience";
    const total = duration + (fadeTrail ? 630 : 0);
    const frames = samples.map(({ offset, distance }) => ({
      offset: offset * duration / total, strokeDashoffset: 1 - distance, opacity: Math.min(1, offset * 12),
    }));
    if (fadeTrail) frames.push({ offset: 1, strokeDashoffset: 0, opacity: 0 });
    play(selector, frames, total, start);
    return samples;
  }
  function follow(start, duration) {
    const samples = ink(".trace", start, duration);
    play(".glint", samples.map(({ x, y, offset }) => ({
      offset, transform: `translate(${x}px,${y}px)`,
      opacity: Math.min(1, offset * 9, (1 - offset) * 7),
    })), duration, start);
  }

  switch (kind) {
    case "research": {
      // The loop and the crossing feather follow the two pen strokes of
      // LX Remex. Lift the feather between strokes, leaving an uninked gap.
      const total = 2720;
      const pose = (x, y, angle, size = .48) =>
        `translate(${x - 6.2}px,${y - 38.9}px) rotate(${angle}deg) scale(${size})`;
      function write(path, start, duration) {
        return ink(path, start, duration).map(({ x, y, offset }) => ({
          transform: pose(x, y, -5 - (x - 5) * .82),
          offset: (start + duration * offset) / total,
        }));
      }
      play(".quill", [
        { transform: pose(6.2, 38.9, 0, 1), easing: glide },
        { transform: pose(4, 30.5, 5, .68), offset: .09, easing: drift },
        ...write(".signature", 435, 1260),
        { transform: pose(25, 23, -11, .52), offset: .674 },
        ...write(".cross", 2010, 415),
        { transform: pose(31.9, 28.5, -28, .54), offset: .965, easing: settle },
        { transform: pose(30.6, 28.7, -25, .55) },
      ], total);
      break;
    }
    case "news": {
      // The wake curls in a pocket of air. As the plane catches it, the
      // last part of the wake is drawn right up to the fold in the tail.
      const total = 2530, start = 130, duration = 1540;
      const wake = ink(".trace", start, duration);
      const pose = (x, y, angle, size) =>
        `translate(${x - 14.4}px,${y - 31.4}px) rotate(${angle}deg) scale(${size})`;
      const catchWind = wake.filter(p => p.distance >= .67);
      play(".breeze", [{ opacity: .9 }, { opacity: 0 }], 380, 25, glide);
      play(".glider", [
        { transform: pose(14.4, 31.4, 0, 1), easing: glide },
        { transform: pose(13.2, 27.1, -5, .86), offset: .18, easing: drift },
        ...catchWind.map(({ x, y, offset, distance }) => {
          const t = (distance - .67) / .33;
          return {
            offset: (start + duration * offset) / total,
            transform: pose(x, y, 12 - t * 18, .74 + t * .12),
          };
        }),
        { transform: pose(20, 25.6, -6, .79), offset: .77, easing: glide },
        { transform: pose(17.7, 29, 1, .96) },
      ], total);
      play(".wing-light", [
        { opacity: 0 }, { opacity: .92, offset: .44 }, { opacity: 0 },
      ], 1220, 730, drift);
      play(".crease", [
        { opacity: 0, strokeDashoffset: .38 },
        { opacity: 1, strokeDashoffset: -.15, offset: .42 },
        { opacity: 0, strokeDashoffset: -1 },
      ], 880, 1230, glide);
      break;
    }
    case "experience": {
      follow(75, 2030);
      // Sunrise catches the left ridge just as the climber crests it.
      play(".dawn", [
        { transform: "translateY(4px) scale(.55)", opacity: 0, easing: glide },
        { transform: "translateY(-2px) scale(1.05)", opacity: .96, offset: .76, easing: settle },
        { transform: "translateY(-2.5px) scale(1)", opacity: .85 },
      ], 1830, 560);
      play(".sunward", [
        { strokeDashoffset: .56, opacity: 0 },
        { strokeDashoffset: -.05, opacity: 1, offset: .39 },
        { strokeDashoffset: -1, opacity: 0 },
      ], 1080, 1810, drift);
      play(".pennant", [
        { transform: "skewY(0deg) scaleX(1)", easing: glide },
        { transform: "skewY(14deg) scaleX(.72)", offset: .19, easing: glide },
        { transform: "skewY(-8deg) scaleX(1.53)", offset: .41, easing: glide },
        { transform: "skewY(11deg) scaleX(.95)", offset: .62, easing: glide },
        { transform: "skewY(-6deg) scaleX(1.4)", offset: .81, easing: settle },
        { transform: "skewY(2deg) scaleX(1.18)" },
      ], 1560, 1530);
      break;
    }
    case "publications": {
      // A sliver of curled paper catches the light first. Its shadow
      // crosses the binding below it and shortens as the page lands.
      play(".paper-curl", [
        { opacity: 0, transform: "scale(.1)" },
        { opacity: .94, transform: "scale(1.38)", offset: .43 },
        { opacity: 0, transform: "scale(.24)" },
      ], 940, 0, drift);
      play(".page-shadow", [
        { opacity: 0, transform: "scaleX(.96)" },
        { opacity: .32, transform: "scaleX(.63)", offset: .32 },
        { opacity: .38, transform: "scaleX(-.8)", offset: .68 },
        { opacity: 0, transform: "scaleX(-1.06)" },
      ], 1310, 165, glide);
      play(".leaf", [
        { transform: "skewY(0deg) scale(1,1)" },
        { transform: "skewY(-11deg) scale(.82,1.04)", offset: .26 },
        { transform: "skewY(0deg) scale(0,1.14)", offset: .52 },
        { transform: "skewY(10deg) scale(-.78,1.07)", offset: .77 },
        { transform: "skewY(0deg) scale(-1,1)" },
      ], 1280, 145, drift);
      play(".bookmark", [
        { transform: "skewX(0deg) scaleY(1)", easing: glide },
        { transform: "skewX(-12deg) scaleY(.76)", offset: .38, easing: settle },
        { transform: "skewX(5deg) scaleY(1.05)", offset: .68, easing: glide },
        { transform: "skewX(0deg) scaleY(1)" },
      ], 1050, 335);
      follow(1460, 900);
      break;
    }
  }
}
