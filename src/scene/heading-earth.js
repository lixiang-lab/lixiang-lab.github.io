function createEarthPainter(canvas, image) {
  const context = canvas.getContext("2d");
  const map = document.createElement("canvas");
  map.width = image.naturalWidth;
  map.height = image.naturalHeight;
  const source = map.getContext("2d");
  if (!context || !source || !map.width || !map.height) return null;

  source.drawImage(image, 0, 0);
  const texture = source.getImageData(0, 0, map.width, map.height).data;
  const frame = context.createImageData(canvas.width, canvas.height);
  const pixels = frame.data;
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  const radius = Math.min(centerX, centerY) - 1.7;
  const latitude = (15 * Math.PI) / 180;
  const cosLatitude = Math.cos(latitude);
  const sinLatitude = Math.sin(latitude);
  const initialLongitude = 0.06;
  const samples = [];

  // Project the visible hemisphere once. Rotation only changes the sampled longitude.
  for (let row = 0; row < canvas.height; row++) {
    const y = (centerY - row - 0.5) / radius;
    for (let column = 0; column < canvas.width; column++) {
      const x = (column + 0.5 - centerX) / radius;
      const distance = Math.hypot(x, y);
      const coverage = Math.min(1, (1 - distance) * radius + 0.5);
      if (coverage <= 0) continue;

      const z = Math.sqrt(Math.max(0, 1 - distance * distance));
      const north = Math.max(
        -1,
        Math.min(1, y * cosLatitude + z * sinLatitude),
      );
      const facing = z * cosLatitude - y * sinLatitude;
      const longitude = 0.5 + Math.atan2(x, facing) / (2 * Math.PI);
      const mapY = 0.5 - Math.asin(north) / Math.PI;
      const textureRow =
        Math.min(map.height - 1, Math.floor(mapY * map.height)) * map.width * 4;
      const light = Math.max(0, -0.47 * x + 0.38 * y + 0.79 * z);
      const shade = 0.47 + 0.62 * light;
      const haze = (1 - z) ** 2 * (0.4 + light * 0.48) + 0.1 + light * 0.24;
      const index = 4 * (row * canvas.width + column);
      pixels[index + 3] = 255 * coverage;
      samples.push({ index, longitude, textureRow, shade, haze });
    }
  }

  return (turns) => {
    const shift = initialLongitude - turns + 1;
    for (const { index, longitude, textureRow, shade, haze } of samples) {
      const column = (longitude + shift) * map.width;
      const left = Math.floor(column);
      const fraction = column - left;
      const a = textureRow + 4 * (left % map.width);
      const b = textureRow + 4 * ((left + 1) % map.width);
      pixels[index] =
        (texture[a] + (texture[b] - texture[a]) * fraction) * shade + 32 * haze;
      pixels[index + 1] =
        (texture[a + 1] + (texture[b + 1] - texture[a + 1]) * fraction) *
          shade +
        65 * haze;
      pixels[index + 2] =
        (texture[a + 2] + (texture[b + 2] - texture[a + 2]) * fraction) *
          shade +
        110 * haze;
    }
    context.putImageData(frame, 0, 0);
  };
}

export function prepareHeadingEarth(canvas, signal) {
  const duration = 9000;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const night = () =>
    document.documentElement.dataset.academicTheme === "night";
  let painter;
  let loading;
  let animation = 0;
  let turns = 0;
  let finish;

  function load() {
    if (!loading) {
      const image = new Image();
      image.src = canvas.dataset.earthTexture;
      loading = image
        .decode()
        .then(() => {
          if (signal.aborted) return;
          painter = createEarthPainter(canvas, image);
          if (painter) {
            painter(0);
            canvas.setAttribute("data-earth-ready", "");
          }
        })
        .catch(() => {});
    }
    return loading;
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
    finish?.();
    finish = undefined;
  }

  document.addEventListener(
    "academic-theme-change",
    () => {
      if (!night()) {
        stop();
        turns = 0;
        painter?.(turns);
      }
    },
    { signal },
  );
  reducedMotion.addEventListener(
    "change",
    () => {
      if (reducedMotion.matches) stop();
    },
    { signal },
  );
  signal.addEventListener("abort", stop, { once: true });
  if (night()) load();
  document.addEventListener(
    "academic-theme-change",
    () => {
      if (night()) load();
    },
    { signal },
  );

  return async () => {
    if (reducedMotion.matches) return;
    await load();
    if (signal.aborted || !painter || !night() || reducedMotion.matches) return;

    stop();
    const started = performance.now();
    const startingTurns = turns;
    return new Promise((resolve) => {
      finish = resolve;
      function advance(now) {
        const progress = Math.min(1, Math.max(0, (now - started) / duration));
        turns = (startingTurns + progress) % 1;
        painter(turns);
        if (progress < 1) animation = requestAnimationFrame(advance);
        else stop();
      }
      animation = requestAnimationFrame(advance);
    });
  };
}
