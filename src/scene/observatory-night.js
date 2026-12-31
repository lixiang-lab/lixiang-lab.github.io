const rise = "cubic-bezier(.22,.04,.38,1)";
const fade = "cubic-bezier(.33,0,.43,1)";

// Sample the preview's light curves once. Only opacity and the positions
// of the highlights are interpolated by the browser during the gesture.
const duration = 4180;
const envelope = Array.from({ length: 41 }, (_, i) => {
  const t = i / 40;
  return { t, gain: Math.sin(Math.PI*t) ** 2 };
});
const pulse = (t, center, spread) => Math.exp(-(((t-center)/spread) ** 2));
// Light travels from the emission nebula to the reflection nebula.
const lobe = (center, strength) => envelope.map(({ t, gain }) => ({
  opacity: strength * pulse(t, center, .19) * Math.min(1, 4*gain),
}));
const rose = lobe(.32, .98);
const blue = lobe(.67, 1);
const ignition = envelope.map(({ t, gain }) => ({
  opacity: .89 * pulse(t, .25, .13) * Math.min(1, 4*gain),
}));
const jet = envelope.map(({ t, gain }) => ({
  transform: `translateX(${9 + 21*t}px) scale(${1 + t},${1 + t + .24*gain})`, opacity: .98 * gain,
}));

// Let the nucleus illuminate the existing dust lanes at different depths.
// Each exposure uses the same paths throughout. Only opacity is animated.
function exposure(peak, riseTime, decay, intensity, base = 0) {
  return Array.from({ length: 97 }, (_, i) => {
    const t = i / 96;
    const distance = (t - peak) / (t < peak ? riseTime : decay);
    const light = Math.cos(Math.min(1, Math.abs(distance)) * Math.PI / 2) ** 2;
    return { opacity: base + intensity * light };
  });
}
const disk = exposure(.22, .22, .77, -.29, 1);
const nucleus = exposure(.17, .17, .32, .96);
const bloom = exposure(.42, .35, .57, .83);
const echoes = Array.from({ length: 12 }, (_, i) => {
  const distance = i / 11;
  const arrival = .23 + .59 * (distance * .8 + distance ** 2 * .2);
  return exposure(arrival, .112, Math.min(.22, 1 - arrival), .96);
});

export function animateSpiral(art, play) {
  play(".galaxy-field", disk, duration);
  play(".core-flare", nucleus, duration);
  play(".halo-bloom", bloom, duration);
  for (const band of art.querySelectorAll(".spiral-echo")) {
    play(band, echoes[Number(band.dataset.phase)], duration);
  }
}

export function animateTrifid(play) {
  play(".trifid-rose", rose, duration);
  play(".trifid-blue", blue, duration);
  play(".star-flare", ignition, duration);
}

export function animateCentaurus(play) {
  play(".core-flare", ignition, duration);
  play(".jet-blue", jet, duration);
  play(".jet-rose", jet, duration);
}

// Light leaves the central star before reaching the outer gas. The poster
// stays put. A soft change in its exposure also works if the atlas is late.
export function animateHelix(play, duration, echo) {
  play(".star-flare", [
    { opacity: 0, transform: "scale(.36)", easing: rise },
    { opacity: 1, transform: "scale(1.25)", offset: .16, easing: fade },
    { opacity: .63, transform: "scale(.83)", offset: .34, easing: fade },
    { opacity: 0, transform: "scale(.4)", offset: .74 },
    { opacity: 0, transform: "scale(.4)" },
  ], duration);
  if (!echo) play(".helix", [
    { opacity: 1, easing: fade },
    { opacity: .62, offset: .16, easing: rise },
    { opacity: 1, offset: .5, easing: fade },
    { opacity: .84, offset: .74, easing: fade },
    { opacity: 1 },
  ], duration);
}
