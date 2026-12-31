import sharp from "sharp";

// Resolve each photograph's palette and sky opacity before it reaches the
// browser. Even the first decoded frame can be composited over any backdrop.
export async function skyStill(photo, width, destination, palette, aperture) {
  const { data, info } = await photo.clone().resize(width).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const height = info.height;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x);
    const rgba = palette(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    // Fade any residual stars cut by the rectangular sensor boundary.
    const edge = Math.min(x, y, width - x - 1, height - y - 1);
    rgba[3] *= Math.min(1, edge / (0.035 * width));
    if (aperture) rgba[3] = Math.min(1, rgba[3]) * aperture((x + .5) / width, (y + .5) / height);
    for (let c = 0; c < 4; c++) {
      data[i+c] = Math.round(255 * Math.min(1, Math.max(0, rgba[c])));
    }
  }
  await sharp(data, {raw: { width, height, channels: 4 }})
    .webp({ quality: 95, alphaQuality: 90, smartSubsample: true, effort: 5 }).toFile(destination);
}
