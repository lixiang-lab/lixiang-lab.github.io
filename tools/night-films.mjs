// Rebuild with node tools/night-films.mjs <NEOWISE.jpg>. The archived comet
// texture uses Giuseppe Donatiello's CC0 stereo pair, no longer shown in News.
// https://commons.wikimedia.org/wiki/File:C2020_F3_(NEOWISE)_on_13_July_2020.jpg
// The browser only needs to move a single predecoded WebP within a 44-unit aperture.
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const size = 112;
const columns = 12;
const frames = columns ** 2;
const width = size * columns;
const scale = size / 44;
const { atan2, hypot, cos, sin, exp, PI, sqrt, min, max, pow } = Math;
const bell = (x) => exp(-x * x);
const clamp = (x) => min(1, max(0, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Static Schwarzschild camera. In units G=M=c=1 the null geodesic in the
// ray's orbital plane satisfies u'' = 3u² - u, u = 1/r. Cache the intersections
// of each ray with the equatorial plane. No physics runs on the client.
function trace(x, y) {
  const b = hypot(x, y);
  const inc = (76 * PI) / 180;
  const first = atan2(cos(inc), (sin(inc) * y) / b);
  let u = 0,
    v = 1 / b,
    angle = 0;
  const layers = [];
  for (let turn = 0; turn < 3; turn++) {
    const target = first + PI * turn;
    if (b > 7 && turn > 0) break;
    while (angle < target) {
      const step = min(0.022, target - angle);
      v += step * 0.5 * (3 * u * u - u);
      u += step * v;
      v += step * 0.5 * (3 * u * u - u);
      angle += step;
      if (u >= 0.5 || u < 0) return layers;
    }
    const r = 1 / u;
    if (r < 5.8 || r > 13.2) continue;
    const az = atan2(-cos(target) / sin(inc), (x / b) * sin(target));
    const edge = ease((r - 5.8) / 0.68) * ease((13.2 - r) / 3.65);
    const speed = pow(6 / r, 1.5);
    const approach = x * sin(inc) * pow(r, -1.5);
    const shift = sqrt(1 - 3 / r) / (1 - approach);
    // A compressed exposure keeps the dim receding image legible at 40px.
    const energy =
      edge * pow(6 / r, 1.19) * pow(shift, 1.14) * (turn ? 0.38 : 1);
    layers.push({ r, az, speed, energy, shift, alpha: edge * 0.89 });
  }
  return layers;
}

function horizon(x, y) {
  const angle = (17 * PI) / 180;
  // Match the centre and projected shadow of the small resting illustration.
  const X = (x * cos(angle) + y * sin(angle)) / 1.49;
  const Y = (y * cos(angle) - x * sin(angle)) / 1.49;
  const b = hypot(X, Y);
  const samples = b < 0.1 ? [] : trace(X, Y);
  // Resolve the thin critical curve separately from the warmer lensed glow.
  // The approaching side is also the brighter side of the orbiting disc.
  const south = 0.5 + (0.5 * Y) / max(b, 0.01);
  const east = X / max(b, 0.01);
  const phi = atan2(Y, X);
  const limb = b - sqrt(27);
  const ring = bell(limb / 0.155) * (1.63 + 0.75 * south + 0.51 * east);
  const arc = bell((limb - 0.54) / 0.32) * (0.25 + 0.86 * south);
  const halo = bell((limb - 0.57) / 0.88) * (0.17 + 0.86 * south);
  const capture = 1 - ease((limb + 0.09) / 0.2);
  return (time) => {
    const phase = phi + time * PI * 6;
    const rim = ring * (1 + 0.15 * sin(phase) + 0.07 * cos(3 * phase));
    let energyAtPixel = rim + halo + arc * (1 + 0.32 * sin(phase + 2 * limb));
    let heat = energyAtPixel * (0.78 + 0.2 * east);
    for (let i = samples.length - 1; i >= 0; i--) {
      const { r, az, speed, energy, shift, alpha } = samples[i];
      // Differential rotation stretches fluctuations into fine filaments.
      const a = az + time * speed * PI * 6.4;
      const eddy =
        cos(a * 2.0 + 0.64 * r + 0.51 * sin(r * 2.1)) +
        0.7 * cos(3 * a - 1.42 * r);
      const filament =
        sin(6 * a + 5.1 * r + 0.73 * sin(4 * a - r)) * sin(2 * a + 2.2 * r);
      const curl = 0.62 + 0.38 * cos(3.52 * r + 0.9 * sin(3 * a + 0.86 * r));
      const knot = exp(5.4 * (cos(a + 0.18 * r) - 1)) * bell((r - 8.8) / 2.22);
      // Broad density waves stay coherent longer than the knots orbiting
      // inside them. Leave valleys between them, even after downsampling.
      const crest =
        0.12 + 0.88 * pow(0.5 + 0.5 * cos(az + 10.7 * time + 0.21 * r), 2);
      const flux =
        energy *
        (0.085 + crest * curl * exp(0.92 * eddy + 0.91 * filament) + 6 * knot);
      const hot = clamp(0.08 + 1.44 * (shift - 0.62) + 0.19 * filament);
      const radiated = flux * (1.65 + 0.35 * hot);
      energyAtPixel = energyAtPixel * (1 - alpha) + radiated;
      heat = heat * (1 - alpha) + radiated * hot;
    }
    const radiance = energyAtPixel + 0.48 * rim + 0.19 * halo;
    return [radiance, 0.84 * radiance + 0.28 * heat, 0.58 * radiance + 0.9 * heat, capture];
  };
}

// NEOWISE is a stereo pair. Use the left observation only. Read the measured
// light of the coma and broad dust fan in coordinates fixed to the nucleus.
// A small median footprint rejects isolated stars on the faint outer tail.
async function cometField(source) {
  const observation = sharp(source);
  const { width, height } = await observation.metadata();
  if (width !== 4284 || height !== 3211) throw new Error("Unexpected NEOWISE framing");
  const side = 1071;
  const data = await observation.extract({ left: 0, top: 0, width: 2142, height })
    .resize(side).median(3).removeAlpha().raw().toBuffer();
  function plume(t) {
    return 1.12 * bell((t - 0.135) / 0.07) +
      0.71 * bell((t - 0.33) / 0.051) + 0.87 * bell((t - 0.53) / 0.09);
  }
  const blank = () => [0, 0, 0, 0];
  return (x, y) => {
    const dx = x + 11.4, dy = y - 9.1;
    const s = 0.678 * dx - 0.735 * dy, h = 0.735 * dx + 0.678 * dy;
    const radius = hypot(dx, dy);
    const envelope = ease((40 - s) / 12) * ease((s + 1.4) / 3);
    if (radius > 9 && (!envelope || h < -0.23 * s - 2 || h > 0.41 * s + 3)) return blank;
    const u = Math.round(234.5 + 34 * (0.242 * s + 0.97 * h));
    const v = Math.round(1444 + 34 * (0.242 * h - 0.97 * s));
    // Measure the excess light over the local twilight sky, which gets
    // bluer with altitude. Leave the surrounding sky completely transparent.
    const k = 3 * (v * side + u);
    const sky = 30 - 6 * ease(s / 22) + 2 * ease((s - 22) / 17);
    const signal = u > 4 && u < side - 4 && v > 4 && v < 1601
      ? max(0, data[k + 1] - sky - 3) / 168 : 0;
    const opt = ease((s + 1.6) / 1.6) * ease((40 - s - 0.58 * max(0, h)) / 16) *
      ease((0.36 * s + 3 - h) / (2 + 0.1 * max(0, s))) * ease((h + 1.9 + 0.1 * s) / 1.5);
    const dust = opt * pow(signal, 1.18);
    const nucleus = 4.3 * bell(radius / 1.22) + 0.95 * bell(radius / 2.22);
    const coma = 0.47 * bell(radius / 3.8) + 0.075 * bell(radius / 6.3);
    // The ion tail reacts faster than the dust. Propagate each pulse
    // outward along the observed tail without moving the nucleus or sky.
    const delay = sqrt(max(0, s) / 41) * 0.51;
    const falloff = envelope * exp(-s / 31);
    return (t) => {
      const power = plume(t);
      const head = nucleus * (1 + 0.43 * power);
      const gas = coma * (1 + 1.3 * power);
      const age = t - s / 103;
      const wave = plume(age);
      const offset = h + s * (0.115 + 0.018 * sin(19 * age) + 0.009 * sin(32 * age));
      const f = offset / (0.44 + 0.028 * s);
      const striae = bell(f * 2.1) + 0.46 * bell(2.3 * (f + 1.14 + 0.38 * sin(15 * age)));
      const ion = falloff * (0.38 * bell(f * 0.65) + striae) * (0.85 + 2.56 * wave);
      const fan = dust * (1.38 + 1.8 * plume(t - delay)) * (1 + 0.08 * cos(4 * h - 0.33 * s + 6 * t));
      return [
        head + gas * 0.36 + fan * 1.08 + ion * 0.43,
        head + gas * 0.91 + fan + ion * 0.84,
        head + gas + fan * 0.84 + ion * 1.65,
        0,
      ];
    };
  };
}

// Integrate the subpixel samples into a high-dynamic-range image. A short
// separable point spread softens the unresolved arcs before tone mapping.
function expose(field, t, warm, size, scale) {
  const pixels = size * size;
  const light = new Float32Array(pixels * 4);
  for (let s = 0; s < field.length; s++) {
    const value = field[s](t);
    const i = s - (s % 4);
    for (let c = 0; c < 4; c++) light[i + c] += value[c] * 0.25;
  }
  const raw = Buffer.alloc(4 * pixels);
  const float = Buffer.alloc(3 * pixels);
  for (let k = 0; k < pixels; k++) {
    for (let c = 0; c < 3; c++)
      float[k * 3 + c] = 255 * min(1, light[k * 4 + c] * 0.53);
  }
  return sharp(float, { raw: { width: size, height: size, channels: 3 } })
    .blur(2.65 * scale)
    .raw()
    .toBuffer()
    .then((blur) => {
      for (let k = 0; k < pixels; k++) {
        const i = k * 4;
        const core = light[i + 3];
        // EHT M87* (2019) colour reference. Deep red around the penumbra,
        // orange on the disc, yellow only at the brightest knots.
        // Limit lens scatter inside the shadow; keep the foreground disk visible.
        const glow = (1 - 0.65 * core) * blur[k * 3] / 189;
        const v = light[i] * 1.28 + glow;
        const channels = warm
          ? [
              1 - exp(-2.64 * v),
              0.93 * (1 - exp(-0.39 * (light[i+1] * 1.28 + glow) ** 1.35)),
              0.49 * (1 - exp(-0.039 * (light[i+2] * 1.28 + glow) ** 2)),
            ]
          : [0, 1, 2].map(
              (c) => 1 - exp(-1.35 * light[i + c] - blur[k * 3 + c] / 272),
            );
        const alpha = max(core, ...channels);
        if (alpha < 0.019) continue;
        for (let c = 0; c < 3; c++)
          raw[i + c] = Math.round(clamp(channels[c] / alpha) * 255);
        const x = k % size,
          y = Math.floor(k / size);
        const border = warm
          ? ease(
              (22 - hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / scale) /
                5.4,
            )
          : ease(min(x, y, size - 1 - x, size - 1 - y) / (2.6 * scale));
        raw[i + 3] = Math.round(255 * alpha * border);
      }
      return raw;
    });
}

function sample(model, size) {
  const scale = size / 44;
  const field = [];
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      for (const px of [0.25, 0.75])
        for (const py of [0.25, 0.75]) {
          field.push(model((col + px) / scale - 22, (row + py) / scale - 22));
        }
    }
  return field;
}
async function render(name, model, still) {
  const field = sample(model, size);
  const warm = model === horizon;
  const startTime = warm ? 0.043 : 0;
  const film = Buffer.alloc(width * width * 4);
  for (let f = 0; f < frames; f++) {
    const image = await expose(field, startTime + f / (frames - 1), warm, size, scale);
    const start = (Math.floor(f / columns) * width + (f % columns)) * size * 4;
    for (let y = 0; y < size; y++) {
      image.copy(film, start + y * width * 4, y * size * 4, (y + 1) * size * 4);
    }
  }
  const target = fileURLToPath(
    new URL("../src/components/artwork/" + name + ".webp", import.meta.url),
  );
  const info = await sharp(film, { raw: { width, height: width, channels: 4 } })
    .webp({ quality: 81, alphaQuality: 72, effort: 5 })
    .toFile(target);
  console.log(name, info.size);
  // Use the same optics and colour response for the poster and the film.
  const side = 240;
  const poster = await expose(
    sample(model, side),
    startTime,
    warm,
    side,
    side / 44,
  );
  await sharp(poster, { raw: { width: side, height: side, channels: 4 } })
    .webp({ quality: 95, alphaQuality: 95, effort: 5 })
    .toFile(
      fileURLToPath(
        new URL(
          "../src/components/artwork/" + still + ".webp",
          import.meta.url,
        ),
      ),
    );
}
if (!process.argv[2]) throw new Error("Pass the CC0 NEOWISE observation linked at the top of this file");
const comet = await cometField(process.argv[2]);
await render("accretion", horizon, "horizon");
await render("solar-wind", comet, "comet");
