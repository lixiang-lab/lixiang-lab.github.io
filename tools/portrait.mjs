// Regenerate from the original transparent PNG with node tools/portrait.mjs (Node 24).
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { portraitWidths } from "../src/data/portrait.ts";

const image = name => fileURLToPath(new URL(`../public/images/lx-portrait${name}`, import.meta.url));
for (const width of portraitWidths) {
  await sharp(image(".png"))
    .resize({ width })
    .webp({ lossless: true, effort: 5 })
    .toFile(image(`-${width}.webp`));
}
