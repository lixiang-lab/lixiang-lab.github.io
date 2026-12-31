// Recreate the test references. Only the SVG drawings appear on the page.
// node tools/galaxies.mjs <spiral.png> [trifid.jpg] [centaurus.jpg]
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { skyStill } from "./sky-still.mjs";

const [spiral, trifid, centaurus] = process.argv.slice(2);
if (!spiral) throw new Error("Pass the 1104 x 622 spiral galaxy reference.");
// WebKit can drop CSS masks on nested SVG images during a transform.
// Keep the transparent aperture in the texture, including during rotation.
function aperture(x, y) {
  const radius = 2 * Math.hypot(x - .5, y - .5);
  const t = Math.max(0, Math.min(1, (1 - radius) / .52));
  return t * t * (3 - 2*t);
}
// Keep the nucleus at (557, 388). The supplied frame stops just 234 pixels
// below it. Extend only the missing outer gas using the other arm's texture
// with a changing pitch and radius, feathering into the measured lower arm.
async function spiralFrame(photo) {
  const n = 768;
  const data = await photo.removeAlpha().raw().toBuffer();
  const rgb = Buffer.alloc(n*n*3);
  for (let j = 0; j < n; ++j) for (let i = 0; i < n; ++i) {
    const x = i - n/2, y = j - n/2;
    const t = Math.min(1, Math.max(0, (y - 171 + 8*Math.cos(x/38))/54));
    const blend = t*t*(3-2*t);
    const src = ((388+y)*1104+557+x)*3;
    let alt = 0;
    if (blend) {
      const angle = .16 + .00065*x + .0009*(y-225) + .028*Math.sin(x/29);
      const scale = .94 + .04*Math.cos(x/75 + y/67);
      const u = Math.round(557 - scale*(x*Math.cos(angle)-y*Math.sin(angle)));
      const v = Math.max(0, Math.round(388 - scale*(y*Math.cos(angle)+x*Math.sin(angle))));
      alt = (1104*v+u)*3;
    }
    for (let c = 0; c < 3; ++c) {
      const sample = blend < 1 ? data[src+c] : 0;
      rgb[3*(j*n+i)+c] = Math.round(sample*(1-blend) + data[alt+c]*blend);
    }
  }
  return sharp(rgb, {raw: {width: n, height: n, channels: 3}});
}
function spiralAperture(x, y) {
  const r = Math.hypot((x-.5)/.5, (y-.5)/.486);
  const t = Math.min(1, Math.max(0, (1-r)/.49));
  return t*t*(3-2*t);
}
function spiralPalette(r, g, b) {
  const y = .27*r + .53*g + .20*b;
  const channel = c => y + (c-y)*1.15 + (y-.56)*.21;
  return [channel(r),channel(g),channel(b), 3*y-.49];
}
// The Centaurus photograph extends beyond its 100-unit viewBox. Bake the
// original 50 x 47.5 falloff into alpha so WebKit cannot reveal its corners.
function centaurusAperture(x, y) {
  const r = Math.hypot((156.25*x - 79.375) / 50, (100*y - 49.375) / 47.5);
  if (r <= .42) return 1;
  if (r < .78) return 1 - .58 * (r - .42) / .36;
  return .42 * Math.max(0, (.98 - r) / .20);
}
const sourceFrame = sharp(spiral);
const meta = await sourceFrame.metadata();
if (meta.width !== 1104 || meta.height !== 622) throw new Error("Unexpected framing for spiral");
await skyStill(await spiralFrame(sourceFrame), 192,
  fileURLToPath(new URL("../src/components/artwork/spiral.webp", import.meta.url)), spiralPalette, spiralAperture);

for (const [name, file, width, height, target, gain, floor, viewport] of [
  // Keep both the red emission and the blue reflection lobes inside the icon.
  ["trifid", trifid, 2048, 1545, 256, 1.65, .34, {left: 227, top: 94, width: 1450, height: 1450}],
  ["centaurus", centaurus, 2560, 1636, 320, 1.9, .45],
]) {
  if (!file) continue;
  const source = sharp(file);
  const frame = await source.metadata();
  if (frame.width !== width || frame.height !== height) throw new Error("Unexpected framing for " + name);
  if (viewport) source.extract(viewport);
  const dest = new URL("../src/components/artwork/" + name + ".webp", import.meta.url);
  // Match the preview exposure even on browsers that skip SVG filters.
  const [exposure, contrast] = name === "trifid" ? [1.05, 1.23] : [1, 1];
  const channel = c => (c * exposure - .5) * contrast + .5;
  await skyStill(source, target, fileURLToPath(dest), (r, g, b) =>
    [channel(r), channel(g), channel(b), gain * (r + g + b) - floor],
    viewport ? aperture : centaurusAperture);
}
