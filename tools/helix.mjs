// Rebuild with node tools/helix.mjs <Helix_Nebula_The_Eye_Of_God_Deography.jpg>. Both WebPs are
// bundled locally. See public/sky/CREDITS.txt for the source and credits.
import sharp from "sharp";
import { skyStill } from "./sky-still.mjs";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) throw new Error("Pass the CC0 observation linked in public/sky/CREDITS.txt");
const output = name => fileURLToPath(new URL("../src/components/artwork/" + name + ".webp", import.meta.url));
const photo = sharp(source);
const { width, height } = await photo.metadata();
if (width !== 2046 || height !== 2048) throw new Error("Unexpected framing for the CC0 Helix");
const clamp = t => Math.min(1, Math.max(0, t));
// Share one sRGB response for the transparent nebula and its light echo.
const palette = (r, g, b) => [
  clamp(1.62*r - .25*b - .29),
  clamp(.22*r + 1.63*g - .36),
  clamp(-.56*r + 2.03*b - .21),
  clamp(2.5*r + g + 4*b - 1.75),
];
await skyStill(photo, 256, output("helix"), palette);
const smooth = x => clamp(x)**2 * (3 - 2*clamp(x));
const bell = x => Math.exp(-x*x);
const side = 112, cols = 12, size = side * cols;
const light = Buffer.alloc(size * size * 4);
// The 56-unit film is centered on the same white dwarf as the 66-unit still.
const half = Math.round(width * 28/66);
const rgb = await photo.extract({left:1066-half, top:1039-half, width:half*2, height:half*2})
  .resize(side).removeAlpha().raw().toBuffer();
for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
  const k = 3 * (y*side + side-1-x);
  const [r, g, b] = palette(rgb[k]/255, rgb[k+1]/255, rgb[k+2]/255);
  const peak = Math.max(r,g,b);
  const dx = (x+.5-side/2)/2, dy = (y+.5-side/2)/2;
  const radius = Math.hypot(dx, dy);
  const falloff = smooth((26-radius)/7) * smooth((peak-.17)/.25);
  if (!falloff) continue;
  // The echo reaches the cyan filaments first, then the two copper arcs.
  // Protect high values from turning white under screen compositing.
  const delay = .15 + radius*.027 + .075*(r-b) + .003*(dx+dy);
  const gas = falloff * (.18 + .5*Math.abs(r-b)) * (1 - .56*peak);
  const core = .42 * bell(radius/1.65);
  for (let f = 0; f < cols*cols; f++) {
    const t = f/(cols*cols-1);
    const pulse = .91*bell((t-delay)/.10) + .21*bell((t-delay-.09)/.155);
    const exposure = clamp(gas*pulse + core*bell((t-.16)/.10));
    if (exposure < .015) continue;
    const j = 4 * ((y + side*Math.floor(f/cols))*size + x + side*(f%cols));
    light[j] = Math.round(255 * r/peak);
    light[j+1] = Math.round(255 * g/peak);
    light[j+2] = Math.round(255 * b/peak);
    light[j+3] = Math.round(255*exposure);
  }
}
await sharp(light, {raw: {width: size, height: size, channels: 4}})
  .webp({quality: 78, alphaQuality: 64, effort: 5}).toFile(output("helix-echo"));
