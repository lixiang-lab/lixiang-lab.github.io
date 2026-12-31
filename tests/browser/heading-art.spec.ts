import { readFile } from "node:fs/promises";
import { test, expect, type Locator, type Page } from "@playwright/test";

// Direct anchors isolate manual gestures from the pending viewport previews.
const destinations = {
  research: "/#research-interests",
  news: "/#news",
  experience: "/#experience",
  publications: "/publications/",
  service: "/service/",
};

// Keep the source images out of the page. Compare the drawing with the
// original crop in the same coordinate system, before animated lighting.
const references: Record<string, string> = {
  research: "horizon", news: "helix", experience: "trifid",
  publications: "spiral", service: "centaurus",
};

const spiralEchoes = Array.from({ length: 12 }, (_, i) => `.sky-drawing .spiral-echo[data-phase="${i}"]`);
const spiralLights = [".core-flare", ".halo-bloom", ...spiralEchoes];
const spiralTracks = [".galaxy-field", ...spiralLights];

async function expectVectorMatch(vector: Locator, kind: string) {
  const file = await readFile("src/components/artwork/" + references[kind] + ".webp");
  const result = await vector.evaluate(async (group, { source, kind }) => {
    const image = new Image();
    image.src = "data:image/webp;base64," + source;
    await image.decode();
    const size = kind === "news" ? Math.round(image.height / 1.5) : image.height;
    // Render both layers at the same subpixel positions. In particular,
    // the Helix source is 256 x 257 and must not be stretched to a square.
    const scale = 3;
    const pixels = size * scale;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = pixels;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    // Average premultiplied colours explicitly. Rasterizer rounding at one
    // sample must not masquerade as a different star or dust lane.
    function sample() {
      const rgba = ctx.getImageData(0, 0, pixels, pixels).data;
      const result = new Float32Array(size * size * 4);
      for (let y = 0; y < pixels; y++) for (let x = 0; x < pixels; x++) {
        const i = 4 * (y * pixels + x);
        const j = 4 * (Math.floor(y / scale) * size + Math.floor(x / scale));
        const alpha = rgba[i+3] / (scale * scale);
        for (let c = 0; c < 3; c++) result[j+c] += rgba[i+c] * alpha / 255;
        result[j+3] += alpha;
      }
      return result;
    }
    ctx.save();
    ctx.scale(pixels / 100, pixels / 100);
    if (kind === "news") {
      ctx.translate(100, 0);
      ctx.scale(-1, 1);
      const width = 150 * image.naturalWidth / image.naturalHeight;
      ctx.drawImage(image, -12.39 * 100 / 44 + (150 - width) / 2, -11.48 * 100 / 44, width, 150);
    } else if (kind === "service") {
      const width = 100 * image.naturalWidth / image.naturalHeight;
      ctx.drawImage(image, -29.375 + (156.25 - width) / 2, .625, width, 100);
    } else ctx.drawImage(image, 0, 0, 100, 100);
    ctx.restore();
    const original = sample();
    ctx.clearRect(0, 0, pixels, pixels);
    const markup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">' +
      group.innerHTML + '</svg>';
    image.src = "data:image/svg+xml," + encodeURIComponent(markup);
    await image.decode();
    ctx.drawImage(image, 0, 0, pixels, pixels);
    const actual = sample();
    const light = (data: Float32Array, i: number) =>
      .25 * data[i] + .6 * data[i+1] + .15 * data[i+2];
    const detail = (data: Float32Array, i: number) => light(data, i) -
      (light(data, i-4) + light(data, i+4) + light(data, i-4*size) + light(data, i+4*size)) / 4;
    let energy = 0, reference = 0, product = 0, halo = 0, haloPixels = 0;
    let error = 0, edge = 0;
    for (let i = 0; i < actual.length; i += 4) {
      for (let j = 0; j < 3; j++) {
        error += Math.abs(original[i+j] - actual[i+j]);
      }
      const x = (i / 4) % size, y = Math.floor(i / 4 / size);
      if (!x || !y || x === size - 1 || y === size - 1) {
        edge = Math.max(edge, actual[i+3]);
      } else if (original[i+3] > 162) {
        const a = detail(original, i), b = detail(actual, i);
        reference += a * a;
        energy += b * b;
        product += a * b;
      } else if (original[i+3] > 18) {
        halo += Math.abs(light(original, i) - light(actual, i));
        haloPixels++;
      }
    }
    return {
      delta: error / (size * size * 3), edge, halo: halo / haloPixels,
      correlation: product / Math.sqrt(reference * energy),
    };
  }, { source: file.toString("base64"), kind });
  expect(result.delta).toBeLessThan(5);
  expect(result.halo).toBeLessThan(5);
  expect(result.correlation).toBeGreaterThan(.65);
  expect(result.edge).toBeLessThan(8);
}

async function switchToNight(page: Page) {
  await page.locator(".switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-academic-theme", "night");
  await page.waitForFunction(() => !document.documentElement.style.getPropertyValue("--glass-night"));
}

// Capture the actual animation targets in the click dispatch. A busy renderer
// can finish a short stroke before the next Playwright round trip.
async function takeAction(button: Locator, theme: "day" | "night") {
  await button.evaluate((node, theme) => {
    node.addEventListener("click", () => {
      const art = node.querySelector(`svg.heading-${theme}-art`)!;
      const tracks = node.getAnimations({ subtree: true });
      const onDrawing = tracks.filter(track => {
        const effect = track.effect;
        return effect instanceof KeyframeEffect && art.contains(effect.target) &&
          Number(effect.getComputedTiming().activeDuration) > 0;
      });
      const end = Math.max(...onDrawing.map(track => Number(track.effect!.getComputedTiming().endTime)));
      node.setAttribute("data-test-tracks", JSON.stringify([onDrawing.length, tracks.length, end, node.getAttribute("data-heading-object")]));
    }, { once: true });
  }, theme);
  if (theme === "day") await button.click();
  else await button.press("Space");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const [animated, total, end, kind] = JSON.parse((await button.getAttribute("data-test-tracks"))!);
  expect(animated).toBeGreaterThan(0);
  expect(animated).toBe(total);
  expect(end).toBeGreaterThanOrEqual(theme === "night" ? 4000 : 2200);
  expect(end).toBeLessThan(4500);
  if (theme === "night") expect(end).toBeCloseTo(kind === "research" ? 4220 : 4180, 2);
  return animated as number;
}

function drawing(sky: Locator) {
  return sky.evaluate(svg => Array.from(svg.querySelectorAll("*"), element => {
    const { opacity, transform, strokeDashoffset } = getComputedStyle(element);
    return [opacity, transform, strokeDashoffset];
  }));
}

async function releaseDrawing(button: Locator, sky: Locator) {
  await button.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => sky.evaluate(svg => svg.getAnimations({ subtree: true }).length)).toBe(0);
}

async function expectNightRest(button: Locator, sky: Locator, kind: "news" | "experience" | "publications") {
  await expect(button).not.toHaveAttribute("data-preview");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => sky.evaluate(svg => svg.getAnimations({ subtree: true }).length)).toBe(0);
  if (kind === "publications") {
    await expect(sky.locator(".galaxy-field")).toHaveCSS("transform", "none");
    await expect(sky.locator(".galaxy-field")).toHaveCSS("opacity", "1");
    for (const layer of spiralLights) await expect(sky.locator(layer)).toHaveCSS("opacity", "0");
    return;
  }
  await expect(button.locator(kind === "news" ? ".helix" : ".trifid")).toHaveCSS("opacity", "1");
  await expect(sky.locator(".star-flare")).toHaveCSS("opacity", "0");
  if (kind === "news") await expect(sky.locator(".film-strip")).toHaveCSS("opacity", "0");
  else {
    await expect(sky.locator(".trifid-rose")).toHaveCSS("opacity", "0");
    await expect(sky.locator(".trifid-blue")).toHaveCSS("opacity", "0");
  }
}

for (const [kind, destination] of Object.entries(destinations)) {
  const selector = `[data-heading-object="${kind}"]`;
  test(kind + " animates the active drawing and resets on a theme change", async ({ page }) => {
    await page.goto(destination);
    const button = page.locator(selector);
    await expect(button).toBeEnabled();
    await expect(button.locator("svg.heading-object-art")).toHaveCount(2);
    await expect(button.locator("img, canvas, foreignObject, .heading-day-art image, filter, [filter]")).toHaveCount(0);
    await expect(button.locator(".galaxy-core, .helix-shell, .trifid-shell, .shadow-core")).toHaveCount(0);
    const vector = button.locator(".heading-night-art g.sky-drawing");
    await expect(vector).toHaveCount(1);
    await expect(button.locator(".heading-night-art image, .heading-night-art pattern, .heading-night-art [stroke-dasharray]")).toHaveCount(0);
    const ids = await page.locator(".heading-night-art [id]").evaluateAll(nodes => nodes.map(node => node.id));
    expect(new Set(ids).size).toBe(ids.length);
    await expectVectorMatch(vector, kind);
    await expect(button.locator("svg.heading-day-art")).toBeVisible();
    await expect(button.locator("svg.heading-night-art")).toHaveCSS("display", "none");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    const dayLabel = await button.getAttribute("aria-label");
    expect(dayLabel).toBeTruthy();
    await takeAction(button, "day");

    await switchToNight(page);
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(button).toHaveAttribute("aria-label", /\S/);
    expect(await button.getAttribute("aria-label")).not.toBe(dayLabel);
    await expect(button.locator("svg.heading-night-art")).toBeVisible();
    await expect(button.locator("svg.heading-day-art")).toHaveCSS("display", "none");
    const sky = button.locator("svg.heading-night-art");
    await expect(vector).toBeVisible();
    await expect(vector).toHaveCSS("opacity", "1");
    if (kind === "news" || kind === "research") await expect(sky.locator(".film-strip[data-decoded]")).toHaveCount(1);
    const initial = await drawing(sky);
    await expect(button.locator(".black-hole")).toHaveCount(kind === "research" ? 1 : 0);
    const count = kind === "publications" ? spiralTracks.length
      : kind === "experience" || kind === "service" ? 3 : 2;
    expect(await takeAction(button, "night")).toBe(count);
    await sky.evaluate(svg => svg.getAnimations({ subtree: true }).forEach(track => track.finish()));
    // A second press after the final frame must replay, including the black hole.
    await expect(button).toHaveAttribute("aria-pressed", "false");
    if (kind === "news" || kind === "experience" || kind === "publications") await expectNightRest(button, sky, kind);
    expect(await drawing(sky)).toEqual(initial);
    expect(await takeAction(button, "night")).toBe(count);
    await releaseDrawing(button, sky);
    expect(await drawing(sky)).toEqual(initial);
  });

  test(kind + " stays still on mouse entry in both themes", async ({ page }) => {
    await page.goto(destination);
    const button = page.locator(selector);
    await expect(button).toBeEnabled();
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    await expect.poll(() => button.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
    const hover = async () => {
      await button.hover();
      expect(await button.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
      await expect(button).toHaveAttribute("aria-pressed", "false");
    };
    await hover();
    await switchToNight(page);
    await hover();
  });
}

for (const pageName of ["research", "publications", "experience", "news", "service"] as const) {
  test(`night ${pageName} has no dark rim when the arrival layer is removed`, async ({ page }) => {
    await page.goto(destinations[pageName]);
    await switchToNight(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    const button = page.locator(`button[data-heading-object="${pageName}"]`);
    await expect(button.locator("g.sky-drawing")).toBeVisible();
    // Hold the sky and the drawing still. The arrival transform normally
    // isolates the article from the backdrop, even once opacity reaches 1.
    await page.addStyleTag({ content: `
      body { background: #252c44 !important }
      #sky { visibility: hidden !important }
    ` });
    await page.evaluate(() => document.fonts.ready);
    const layer = page.locator(".academic-module-content");
    const resting = await button.screenshot();
    await layer.evaluate(el => { el.style.transform = "translateY(0px)"; });
    const arriving = await button.screenshot();
    const counts = await page.evaluate(async (images) => {
      const [before, during] = await Promise.all(images.map(async png => {
        const image = new Image();
        image.src = "data:image/png;base64," + png;
        await image.decode();
        const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height);
      }));
      let darkened = 0, lit = 0, rim = 0, belowSky = 0;
      const { width, height, data } = before;
      for (let i = 0; i < data.length; i += 4) {
        const sum = data[i] + data[i+1] + data[i+2];
        if (sum > 360) lit++;
        if (sum - during.data[i] - during.data[i+1] - during.data[i+2] > 18) darkened++;
        // A baked-in dark ring can be identical in both frames. Compare the
        // outer dust lanes with the actual #252c44 sky behind the drawing.
        const x = (i / 4) % width, y = Math.floor(i / 4 / width);
        const radius = Math.hypot((2*x + 1)/width - 1, (2*y + 1)/height - 1);
        if (radius >= .7 && radius < .95) {
          rim++;
          if (sum < 0x25 + 0x2c + 0x44 - 3 * 4) belowSky++;
        }
      }
      return { darkened, lit, rimFraction: belowSky / rim };
    }, [resting.toString("base64"), arriving.toString("base64")]);
    expect(counts.lit).toBeGreaterThan(20);
    expect(counts.darkened).toBeLessThan(8);
    if (pageName === "publications") expect(counts.rimFraction).toBeLessThan(.02);
  });
}

test("the Helix Nebula lights from the center, stays registered and releases mid-echo", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await page.goto(destinations.news);
  const button = page.locator('[data-heading-object="news"]');
  const sky = button.locator("svg.heading-night-art");
  const film = sky.locator(".sky-film[data-film]");
  const url = new URL((await film.getAttribute("data-film"))!, page.url()).href;
  await expect(button).toBeEnabled();
  await expect(film.locator("image")).toHaveCount(0);
  expect(requests).not.toContain(url);
  await switchToNight(page);
  await expect(page.locator("#news")).toContainText("News");
  await expect(film.locator(".film-strip[data-decoded]")).toHaveCount(1);
  expect(requests.filter(request => request === url)).toHaveLength(1);
  await expect(sky.locator(".helix .sky-drawing")).toBeVisible();
  await expectNightRest(button, sky, "news");
  const initial = await drawing(sky);
  await takeAction(button, "night");
  const samples = await sky.evaluate(svg => {
    const tracks = svg.getAnimations({ subtree: true });
    tracks.forEach(t => t.pause());
    const style = (selector: string) => getComputedStyle(svg.querySelector(selector)!);
    const seek = (ms: number) => tracks.forEach(t => { t.currentTime = ms; });
    const samples = Array.from({ length: 101 }, (_, i) => {
      seek(4180 * i / 100);
      const pos = new DOMMatrix(style(".film-strip").transform);
      return {
        flare: Number(style(".star-flare").opacity),
        atlas: Number(style(".film-strip").opacity),
        frame: -pos.e/44 - 12*pos.f/44,
        base: style(".helix").transform,
      };
    });
    seek(2480);
    return samples;
  });
  expect(samples.every(s => s.base === "none")).toBe(true);
  expect(samples[0].flare).toBe(0);
  expect(samples[16].flare).toBeGreaterThan(.98);
  expect(samples[34].flare).toBeGreaterThan(.45);
  expect(samples[74].flare).toBe(0);
  expect(samples[0].atlas).toBe(0);
  expect(samples[50].atlas).toBe(1);
  expect(samples[100].atlas).toBe(0);
  expect(samples.every((s, i) => Number.isInteger(s.frame) && (!i || s.frame > samples[i-1].frame))).toBe(true);
  await releaseDrawing(button, sky);
  expect(await drawing(sky)).toEqual(initial);
  await page.locator('nav a[href="/service/"]').click();
  await expect(page.locator('[data-heading-object="service"]')).toBeEnabled();
  await expect(page.locator("#helix-window, .film-strip")).toHaveCount(0);
});

test("Trifid lights the two clouds separately without moving the drawing", async ({ page }) => {
  await page.goto(destinations.experience);
  await switchToNight(page);
  const button = page.locator('[data-heading-object="experience"]');
  await expect(button).toHaveAccessibleName("Illuminate the Trifid Nebula");
  const sky = button.locator(".heading-night-art");
  await expect(sky.locator(".sky-film, .film-strip")).toHaveCount(0);
  await expect(sky.locator(".trifid .sky-drawing")).toBeVisible();
  await expectNightRest(button, sky, "experience");
  const initial = await drawing(sky);
  await takeAction(button, "night");
  const samples = await sky.evaluate(svg => {
    const tracks = svg.getAnimations({ subtree: true });
    tracks.forEach(t => t.pause());
    const seek = (ms: number) => tracks.forEach(t => { t.currentTime = ms; });
    const light = (name: string) => Number(getComputedStyle(svg.querySelector(name)!).opacity);
    const field = svg.querySelector<SVGGElement>(".sky-drawing")!;
    const frames = Array.from({ length: 41 }, (_, i) => {
      seek(4180 * i / 40);
      const { a, b, c, d, e, f } = field.getCTM()!;
      return { rose: light(".trifid-rose"), blue: light(".trifid-blue"), star: light(".star-flare"),
        field: [a, b, c, d, e, f].join() };
    });
    seek(2100);
    return frames;
  });
  expect(new Set(samples.map(s => s.field)).size).toBe(1);
  for (const name of ["rose", "blue", "star"] as const) {
    expect(samples[0][name]).toBe(0);
    expect(samples.at(-1)![name]).toBeCloseTo(0);
    expect(Math.max(...samples.map(s => s[name]))).toBeGreaterThan(.1);
  }
  expect(samples.some(s => s.rose > s.blue + .05)).toBe(true);
  expect(samples.some(s => s.blue > s.rose + .05)).toBe(true);
  await releaseDrawing(button, sky);
  expect(await drawing(sky)).toEqual(initial);
});

async function nightGalaxy(page: Page, route: "publications" | "service") {
  await page.goto(destinations[route]);
  await switchToNight(page);
  const button = page.locator(`[data-heading-object="${route}"]`);
  const sky = button.locator("svg.heading-night-art.galaxy");
  const subject = references[route];
  await expect(sky.locator("." + subject + " .sky-drawing")).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const offset = await button.evaluate(node => {
      const box = node.getBoundingClientRect();
      const art = node.querySelector(".galaxy")!.getBoundingClientRect();
      return Math.hypot(art.x + art.width/2 - box.x - box.width/2, art.y + art.height/2 - box.y - box.height/2);
    });
    expect(offset).toBeLessThan(.1);
  }
  return { button, sky };
}

test("the spiral galaxy lights outward along stationary arms and can be interrupted", async ({ page }) => {
  const { button, sky } = await nightGalaxy(page, "publications");
  await expect(button).toHaveAccessibleName("Illuminate the spiral galaxy");
  await expect(sky.locator(".imprint.spiral .galaxy-field .sky-drawing")).toHaveCount(1);
  await expect(sky.locator(".companion, .disk-star, .sky-film, .north-light, .south-light")).toHaveCount(0);
  await expect(sky.locator('.core-flare use[href="#spiral-glow"]')).toHaveCount(2);
  await expect(sky.locator('.halo-bloom use[href="#spiral-glow"]')).toHaveCount(1);
  const bands = sky.locator(".sky-drawing .spiral-echo");
  await expect(bands).toHaveCount(spiralEchoes.length);
  expect(await bands.evaluateAll(groups => groups.every(group =>
    group.querySelectorAll("path[d]:not([d=''])").length > 1))).toBe(true);
  await expectNightRest(button, sky, "publications");
  const initial = await drawing(sky);
  expect(await takeAction(button, "night")).toBe(spiralTracks.length);
  const { samples, stationary } = await sky.evaluate((svg, selectors) => {
    const tracks = svg.getAnimations({ subtree: true });
    tracks.forEach(t => t.pause());
    const field = svg.querySelector<SVGGElement>(".sky-drawing")!;
    const layers = selectors.map(selector => svg.querySelector<SVGGElement>(selector)!);
    const placements = new Set<string>();
    const geometry = [field, ...layers];
    // Seek through the same frames independently of the runner's rendering speed.
    const intervals = 200;
    const frames = Array.from({ length: intervals + 1 }, (_, i) => {
      tracks.forEach(t => { t.currentTime = 4180 * i / intervals; });
      placements.add(geometry.map(layer => {
        const { a, b, c, d, e, f } = layer.getCTM()!;
        return [a, b, c, d, e, f].join();
      }).join("|"));
      return layers.map(layer => Number(getComputedStyle(layer).opacity));
    });
    tracks.forEach(t => { t.currentTime = 2100; });
    return { samples: frames, stationary: placements.size === 1 };
  }, spiralTracks);
  expect(stationary).toBe(true);
  const [, core, halo, ...echoes] = spiralTracks.map((selector, i) => {
    const rest = selector === ".galaxy-field" ? 1 : 0;
    const curve = samples.map(frame => Math.abs(frame[i] - rest));
    expect(curve[0], selector).toBeCloseTo(0);
    expect(curve.at(-1), selector).toBeCloseTo(0);
    const peak = Math.max(...curve);
    expect(peak, selector).toBeGreaterThan(spiralEchoes.includes(selector) ? .5 : 0);
    // One smooth rise and fall has a total variation of twice its amplitude.
    const steps = curve.slice(1).map((v, j) => Math.abs(v - curve[j]));
    expect(Math.max(...steps), selector).toBeLessThan(.16);
    expect(steps.reduce((a, b) => a + b, 0), selector).toBeLessThan(2 * peak + .03);
    return curve.indexOf(peak);
  });
  expect(core).toBeLessThan(echoes[0]);
  expect(halo).toBeGreaterThan(echoes[0]);
  expect(halo).toBeLessThan(echoes.at(-1)!);
  for (let i = 1; i < echoes.length; i++) expect(echoes[i]).toBeGreaterThan(echoes[i - 1]);
  // At least one band stays lit while the wave travels between the inner and outer dust.
  const wave = samples.slice(echoes[0], echoes.at(-1)).map(s => Math.max(...s.slice(-spiralEchoes.length)));
  expect(Math.min(...wave)).toBeGreaterThan(.1);
  await releaseDrawing(button, sky);
  expect(await drawing(sky)).toEqual(initial);
});

test("night service keeps Centaurus centered as the jets move and can be interrupted", async ({ page }) => {
  const { button, sky } = await nightGalaxy(page, "service");
  const initial = await drawing(sky);
  await takeAction(button, "night");
  const samples = await sky.evaluate(svg => {
    const tracks = svg.getAnimations({ subtree: true });
    tracks.forEach(track => track.pause());
    return [0, .25, .5, .75, 1].map(t => {
      tracks.forEach(track => { track.currentTime = t * 4180; });
      const style = getComputedStyle(svg.querySelector(".jet-blue")!);
      const core = getComputedStyle(svg.querySelector(".core-flare")!);
      const side = (s: string) => {
        const matrix = svg.querySelector<SVGGraphicsElement>(s)!.getCTM()!;
        return matrix.e - svg.querySelector<SVGGraphicsElement>(".galaxy-lights")!.getCTM()!.e;
      };
      return {
        x: new DOMMatrix(style.transform).e, alpha: Number(style.opacity),
        core: Number(core.opacity), field: getComputedStyle(svg.querySelector(".sky-drawing")!).transform,
        right: side(".jet-blue"), left: side(".jet-rose"),
      };
    });
  });
  expect(new Set(samples.map(s => s.field)).size).toBe(1);
  expect(samples[0].alpha).toBe(0);
  expect(samples[2].alpha).toBeGreaterThan(.6);
  expect(samples[4].alpha).toBeCloseTo(0);
  expect(samples[3].x).toBeGreaterThan(samples[1].x);
  expect(samples[1].core).toBeGreaterThan(samples[2].core);
  expect(samples[2].right).toBeGreaterThan(0);
  expect(samples[2].left).toBeCloseTo(-samples[2].right);
  await sky.evaluate(svg => svg.getAnimations({ subtree: true }).forEach(a => { a.currentTime = 2100; }));
  await releaseDrawing(button, sky);
  expect(await drawing(sky)).toEqual(initial);
});

for (const [path, kinds] of [
  ["/", ["research", "experience", "news"]],
  ["/publications/", ["publications"]],
  ["/service/", ["service"]],
] as const) {
  test(`missing films at ${path} leave detailed, interactive vector drawings`, async ({ page }) => {
    await page.route(/\/(accretion|helix-echo)\..*webp(?:\?|$)/, route => route.abort());
    await page.goto(destinations[kinds[0]]);
    await switchToNight(page);
    await page.addStyleTag({ content: "body { background: #101622 !important } #sky { visibility: hidden !important }" });
    for (const kind of kinds) {
      const button = page.locator(`[data-heading-object="${kind}"]`);
      const sky = button.locator("svg.heading-night-art");
      await expect(sky.locator("image[data-decoded]")).toHaveCount(0);
      const preview = sky.locator("g.sky-drawing");
      await expect(preview).toBeVisible();
      await expect(preview).toHaveCSS("opacity", "1");
      const pixels = await page.evaluate(async png => {
        const img = new Image();
        img.src = "data:image/png;base64," + png;
        await img.decode();
        const ctx = new OffscreenCanvas(img.width, img.height).getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height).data;
        let lit = 0;
        const tones = new Set<number>();
        for (let i = 0; i < data.length; i += 4) {
          const sum = data[i] + data[i+1] + data[i+2];
          if (sum > 150) {
            lit++;
            tones.add(Math.floor(sum / 24));
          }
        }
        return { lit, tones: tones.size };
      }, (await button.screenshot()).toString("base64"));
      expect(pixels.lit).toBeGreaterThan(20);
      expect(pixels.tones).toBeGreaterThan(4);
      const counts = { research: 1, experience: 3, news: 2, publications: spiralTracks.length, service: 3 };
      expect(await takeAction(button, "night")).toBe(counts[kind]);
      await expect(preview).toBeVisible();
      await releaseDrawing(button, sky);
      await expect(preview).toBeVisible();
    }
  });
}

test("night films load on demand and never slide between neighbouring frames", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => {
    if (/\/(accretion|helix-echo)\./.test(request.url())) requests.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator('[data-heading-object="research"]')).toBeEnabled();
  expect(requests).toHaveLength(0);
  await switchToNight(page);
  await expect(page.locator(".film-strip[data-decoded]")).toHaveCount(2);
  expect(requests).toHaveLength(2);
  for (const name of ["research", "news"]) {
    const button = page.locator(`[data-heading-object="${name}"]`);
    const samples = await button.evaluate(el => {
      (el as HTMLButtonElement).click();
      const film = el.querySelector(".film-strip")!;
      const animation = film.getAnimations()[0];
      animation.pause();
      return [0.21, 0.26, 0.43, 0.68, 0.84].map(t => {
        animation.currentTime = t * Number(animation.effect!.getComputedTiming().endTime);
        const style = getComputedStyle(film);
        const m = new DOMMatrix(style.transform);
        return [m.e / -44, m.f / -44, Number(style.opacity)];
      });
    });
    expect(samples.every(([x, y, a]) => Number.isInteger(x) && Number.isInteger(y) && a === 1)).toBe(true);
    expect(new Set(samples.map(([x,y]) => 12*y+x)).size).toBe(samples.length);
    await button.click();
    await expect(button.locator(".film-strip")).toHaveCSS("opacity","0");
    await expect(button.locator(name === "news" ? ".helix" : ".still-sky")).toHaveCSS("opacity", "1");
  }
});

test("interrupting the black hole keeps its light and resumes the same atlas frame", async ({ page }) => {
  await page.goto(destinations.research);
  const button = page.locator('[data-heading-object="research"]');
  await expect(button).toBeEnabled();
  await switchToNight(page);
  await expect(button.locator(".film-strip[data-decoded]")).toHaveCount(1);
  const samples = await button.evaluate(node => {
    const art = node.querySelector(".heading-night-art")!;
    const film = art.querySelector(".film-strip")!;
    const still = art.querySelector(".still-sky")!;
    function pose() {
      const style = getComputedStyle(film);
      const opacity = Number(style.opacity);
      const m = new DOMMatrix(style.transform);
      return {
        frame: [m.e / -44, m.f / -44],
        opacity,
        coverage: opacity + (1 - opacity) * Number(getComputedStyle(still).opacity),
      };
    }
    function press() {
      (node as HTMLButtonElement).click();
      const tracks = art.getAnimations({ subtree: true });
      tracks.forEach(track => track.pause());
      return tracks;
    }
    const first = press();
    first.forEach(track => { track.currentTime = 1720; });
    const playing = pose();
    const returning = press();
    const release = Array.from({ length: 15 }, (_, i) => {
      returning.forEach(track => { track.currentTime = i * 10; });
      return pose();
    });
    const again = press();
    const resumed = pose();
    again.forEach(track => { track.currentTime = Number(track.currentTime) + 100; });
    return { playing, release, resumed, next: pose() };
  });
  expect(samples.playing.opacity).toBe(1);
  expect(samples.release.every(p => p.coverage > .9)).toBe(true);
  for (const frame of samples.release) expect(frame.frame).toEqual(samples.playing.frame);
  expect(samples.resumed.frame).toEqual(samples.playing.frame);
  expect(samples.resumed.opacity).toBeCloseTo(samples.release.at(-1)!.opacity);
  expect(samples.next.frame.every(Number.isInteger)).toBe(true);
  expect(samples.next.frame).not.toEqual(samples.playing.frame);
  await releaseDrawing(button, button.locator(".heading-night-art"));
});

test("a second click stops the black hole at its tail and a third plays a full gesture", async ({ page }) => {
  await page.goto(destinations.research);
  const button = page.locator('[data-heading-object="research"]');
  await expect(button).toBeEnabled();
  await switchToNight(page);
  await expect(button.locator(".film-strip[data-decoded]")).toHaveCount(1);
  const result = await button.evaluate(node => {
    const press = () => (node as HTMLButtonElement).click();
    const art = node.querySelector(".heading-night-art")!;
    const film = art.querySelector(".film-strip")!;
    press();
    art.getAnimations({ subtree: true }).forEach(track => {
      track.pause();
      track.currentTime = 4100;
    });
    press();
    const stopped = node.getAttribute("aria-pressed") === "false";
    const returning = film.getAnimations();
    returning.forEach(track => { track.pause(); track.currentTime = 60; });
    press();
    const replay = film.getAnimations().find(track => Number(track.effect!.getComputedTiming().endTime) > 4000)!;
    const remaining = Number(replay.effect!.getComputedTiming().endTime) - Number(replay.currentTime);
    return { stopped, returning: returning.length, remaining, pressed: node.getAttribute("aria-pressed") };
  });
  expect(result).toMatchObject({ stopped: true, returning: 1, pressed: "true" });
  expect(result.remaining).toBeGreaterThan(4000);
  await releaseDrawing(button, button.locator(".heading-night-art"));
});

test("reduced-motion Experience shows the sunrise without animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(destinations.experience);
  const button = page.locator('[data-heading-object="experience"]');
  const sun = button.locator(".heading-day-art .dawn");
  await expect(sun).toHaveCSS("opacity", "0");
  await button.click();
  await expect(sun).toHaveCSS("opacity", "0.85");
  expect(await button.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
  await button.click();
  await expect(sun).toHaveCSS("opacity", "0");
});

test("a failed film or reduced motion leaves a readable night illustration", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await switchToNight(page);
  await expect(page.locator(".film-strip")).toHaveCount(0);
  await page.route(/\/(accretion|helix-echo)\./, route => route.abort());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".film-strip")).toHaveCount(2);
  const button = page.locator('[data-heading-object="research"]');
  await button.click();
  await button.evaluate(el => el.getAnimations({ subtree: true }).forEach(track => {
    track.pause();
    track.currentTime = 1500;
  }));
  await expect(button.locator(".still-sky")).toHaveCSS("opacity", "1");
  await expect(button.locator(".film-strip")).toHaveCSS("visibility", "hidden");
  await expect(button.locator(".sky-drawing")).toBeVisible();
  const news = page.locator('[data-heading-object="news"]');
  await takeAction(news, "night");
  await expect(news.locator(".film-strip")).toHaveCSS("visibility", "hidden");
  await expect(news.locator(".helix .sky-drawing")).toBeVisible();
  await releaseDrawing(news, news.locator(".heading-night-art"));
});

test("a press before the theme midpoint plays on the incoming drawing", async ({ page }) => {
  await page.goto(destinations.publications);
  const button = page.locator('[data-heading-object="publications"]');
  await expect(button).toBeEnabled();
  for (const mode of ["night", "day"]) {
    const result = await button.evaluate(async (node, mode) => {
      const root = document.documentElement;
      document.querySelector<HTMLButtonElement>(".switch")!.click();
      (node as HTMLButtonElement).click();
      const initial = root.dataset.academicTheme;
      const started = performance.now();
      do {
        await new Promise(requestAnimationFrame);
      } while ((root.dataset.academicTheme !== mode || root.hasAttribute("data-twilight")) &&
        performance.now() - started < 6000);
      const active = node.querySelector(".heading-" + mode + "-art")!.getAnimations({ subtree: true });
      active.forEach(track => track.pause());
      return { initial, active: active.length, pressed: node.getAttribute("aria-pressed") };
    }, mode);
    expect(result.initial).not.toBe(mode);
    expect(result.active).toBeGreaterThan(0);
    expect(result.pressed).toBe("true");
  }
});

for (const reverse of [false, true]) {
  test(`a press survives the last night frame and a theme ${reverse ? "reversal" : "handoff"}`, async ({ page }) => {
    await page.goto(destinations.publications);
    const button = page.locator('[data-heading-object="publications"]');
    await expect(button).toBeEnabled();
    await switchToNight(page);
    const result = await button.evaluate(async (node, reverse) => {
      const root = document.documentElement;
      const dial = document.querySelector<HTMLButtonElement>(".switch")!;
      const press = () => (node as HTMLButtonElement).click();
      press();
      const original = node.querySelector(".heading-night-art")!.getAnimations({ subtree: true });
      original.forEach(track => {
        track.pause();
        track.currentTime = Number(track.effect!.getComputedTiming().endTime) - 100;
      });
      dial.click();
      press();
      // Finish the old exposure before the sky's next frame, independently
      // of the machine's rendering speed. No second press on the new face.
      original.forEach(track => track.finish());
      await Promise.all(original.map(track => track.finished));
      const before = root.dataset.academicTheme;
      if (reverse) dial.click();
      const mode = reverse ? "night" : "day";
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
      } while ((root.dataset.academicTheme !== mode || root.hasAttribute("data-twilight")) &&
        performance.now() - start < 6000);
      const art = node.querySelector(".heading-" + mode + "-art")!;
      const playing = art.getAnimations({ subtree: true }).some(track =>
        !original.includes(track) && track.playState === "running" &&
        Number(track.effect!.getComputedTiming().endTime) > 1000
      );
      const pressed = node.getAttribute("aria-pressed");
      press();
      return { before, playing, pressed, stopped: node.getAttribute("aria-pressed") === "false" };
    }, reverse);
    expect(result).toEqual({ before: "night", playing: true, pressed: "true", stopped: true });
  });
}

test("clicking the night drawing during a page turn does not replay the day animation", async ({ page }) => {
  await page.goto("/publications/");
  await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
  const button = page.locator('[data-heading-object="publications"]');
  await button.click();
  await button.evaluate(node => node.getAnimations({ subtree: true }).forEach(track => track.finish()));
  await page.locator(".switch").click();
  await page.waitForFunction(() => document.documentElement.dataset.academicTheme === "night");
  await takeAction(button, "night");
  // Both drawings are deliberately displayed throughout twilight. Hold
  // the active night gesture so it cannot finish before the return click.
  await button.locator(".heading-night-art").evaluate(art =>
    art.getAnimations({ subtree: true }).forEach(track => track.pause()));
  await expect(page.locator('html[data-academic-theme="night"]:not([data-twilight])')).toBeAttached({ timeout: 12_000 });
  await expect(button.locator(".heading-day-art")).toHaveCSS("display", "none");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.locator(".switch").click();
  await expect(page.locator('html[data-academic-theme="day"]:not([data-twilight])')).toBeAttached({ timeout: 12_000 });
  await expect(button.locator(".heading-night-art")).toHaveCSS("display", "none");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).toHaveAttribute("aria-label", "Turn the page");
});

for (const kind of ["experience", "publications", "news"] as const) for (const width of [1440, 390]) {
  test(`${kind} day and night ink dissolve in place without a temporary overlay at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(destinations[kind]);
    await expect(page.locator("html")).toHaveAttribute("data-rendering", "");
    // The first visit lifts the entire heading as the page comes in.
    // Measure theme changes from the settled heading, independent of GPU startup.
    await expect(page.locator("html")).not.toHaveAttribute("data-module-reveal");
    await page.evaluate(() => document.fonts.ready);
    const samples = await page.evaluate(async ({ kind, spiralTracks }) => {
      const button = document.querySelector<HTMLButtonElement>(`[data-heading-object="${kind}"]`)!;
      const dial = document.querySelector<HTMLButtonElement>(".switch")!;
      const day = button.querySelector(".heading-day-art")!;
      const night = button.querySelector(".heading-night-art")!;
      const preview = night.querySelector(".sky-drawing")!;
      const star = night.querySelector(kind === "publications" ? ".core-flare" : ".star-flare")!;
      const layers = kind === "news" ? ["#helix-window", ".sky-film"] :
        kind === "experience" ? [".trifid-rose", ".trifid-blue"] : spiralTracks;
      const effects = layers.map(selector => night.querySelector(selector)!);
      // Light spots reuse the same static SVG gradient. No new copies
      // of the artwork should appear while the two themes crossfade.
      const lights = [...night.querySelectorAll(kind === "publications" ? 'use[href="#spiral-glow"]' : 'use[href="#trifid-glow"]')];
      const initial = button.getBoundingClientRect();
      const result = [];
      for (const destination of ["night", "day"]) {
        dial.click();
        let blend = false, stable = true, same = true, monotone = true;
        let previous = destination === "night" ? 0 : 1;
        const start = performance.now();
        do {
          await new Promise(requestAnimationFrame);
          const opacity = (node: Element) => {
            const css = getComputedStyle(node);
            return css.display === "none" ? 0 : Number(css.opacity);
          };
          const a = opacity(day), b = opacity(night);
          blend ||= a > .06 && b > .06 && a < 1 && b < 1;
          const current = button.getBoundingClientRect();
          stable &&= a + b > .64 && a + b <= 1.01 &&
            Math.abs(current.left - initial.left) < .1 && Math.abs(current.top - initial.top) < .1;
          same &&= day.isConnected && night.isConnected && button.querySelectorAll("svg").length === 2 &&
            star.isConnected && effects.every(layer => layer.isConnected) &&
            preview.isConnected && button.querySelectorAll("g.sky-drawing").length === 1 &&
            button.querySelectorAll("image:not(.film-strip)").length === 0 &&
            (kind === "news" ? night.querySelectorAll("clipPath").length === 1 && effects[1].childElementCount <= 1 :
              !night.querySelector(".sky-film, .film-strip")) &&
            lights.length === (kind === "publications" ? 3 : kind === "news" ? 0 : 5) &&
            button.querySelectorAll("use").length === lights.length &&
            lights.every(light => night.contains(light)) &&
            !button.querySelector("canvas, .heading-transit");
          monotone &&= destination === "night" ? b >= previous : b <= previous;
          previous = b;
        } while (performance.now() - start < 5000 &&
          (document.documentElement.dataset.academicTheme !== destination ||
           document.documentElement.style.getPropertyValue("--glass-night")));
        result.push({ blend, stable, same, monotone, end: previous });
      }
      return result;
    }, { kind, spiralTracks });
    expect(samples).toEqual([1, 0].map(end => ({ blend: true, stable: true, same: true, monotone: true, end })));
  });
}

test("drawings keep their size and stay centered beside desktop and mobile headings", { tag: "@layout" }, async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    function measureEntry() {
      document.querySelectorAll<SVGSVGElement>(".heading-day-art").forEach(art => {
        art.dataset.entryWidth = String(art.getBoundingClientRect().width);
      });
    }
    measureEntry();
    document.addEventListener("astro:after-swap", measureEntry);
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/publications/", "/service/"]) {
      const link = page.locator(`nav a[href="${route}"]`);
      if (new URL(page.url()).pathname !== route) await link.click();
      await expect(link).toHaveAttribute("aria-current", "page");
      await page.evaluate(() => document.fonts.ready);
      const sizes = await page.locator(".heading-with-object").evaluateAll(headings =>
        headings.map(heading => {
          const button = heading.querySelector(".heading-object")!.getBoundingClientRect();
          const text = heading.querySelector(".academic-heading-text")!.getBoundingClientRect();
          const art = heading.querySelector<SVGSVGElement>(".heading-day-art")!;
          const drawing = art.getBoundingClientRect();
          return {
            target: [button.width, button.height],
            offset: Math.abs(button.top + button.height / 2 - text.top - text.height / 2),
            inset: Math.abs(drawing.left + drawing.width / 2 - button.left - button.width / 2),
            entering: Number(art.dataset.entryWidth),
            settled: drawing.width,
          };
        }),
      );
      expect(sizes).toHaveLength(Object.values(destinations).filter(url => url.split("#")[0] === route).length);
      for (const size of sizes) {
        // Fractional translations during page entry introduce subpixel DOMRect rounding.
        for (const dimension of size.target) expect(dimension).toBeCloseTo(44, 2);
        expect(size.offset).toBeLessThan(0.5);
        expect(size.inset).toBeLessThan(0.5);
        expect(size.entering).toBeGreaterThan(0);
        expect(size.settled).toBeCloseTo(size.entering, 1);
      }
    }
  }
});

for (const theme of ["day", "night"] as const) {
  test(`a click at the tail of the ${theme} preview gives a fresh gesture`, async ({ page }) => {
    await page.goto("/service/");
    if (theme === "night") await switchToNight(page);
    await page.locator('nav a[href="/publications/"]').click();
    const replayed = await page.waitForFunction(mode => {
      const button = document.querySelector<HTMLButtonElement>('[data-heading-object="publications"]');
      if (button?.dataset.preview !== mode) return false;
      const svg = button.querySelector(".heading-" + mode + "-art")!;
      const preview = svg.getAnimations({ subtree: true });
      if (!preview.length) return false;
      for (const track of preview) {
        if (mode === "day") track.finish();
        else track.currentTime = Number(track.effect!.getComputedTiming().endTime) - 100;
      }
      button.click();
      const fresh = svg.getAnimations({ subtree: true }).filter(track =>
        !preview.includes(track) && track.playState === "running" &&
        Number(track.effect!.getComputedTiming().endTime) > 1000
      );
      return { pressed: button.getAttribute("aria-pressed"), fresh: fresh.length > 0 };
    }, theme);
    expect(await replayed.jsonValue()).toEqual({ pressed: "true", fresh: true });
    await replayed.dispose();
  });

  for (const takeOver of [false, true]) {
    const behavior = takeOver ? "yields to a click" : "returns to rest";
    test(`the ${theme} publications preview ${behavior}`, async ({ page }) => {
      await page.goto("/service/");
      if (theme === "night") await switchToNight(page);
      await page.locator('nav a[href="/publications/"]').click();
      const button = page.locator('[data-heading-object="publications"]');
      const art = button.locator(`svg.heading-${theme}-art`);
      if (takeOver) {
        // Observe both sides of one click in the same frame. The one-shot
        // animation can finish during a round trip to the test runner.
        const handoff = await page.waitForFunction(theme => {
          const node = document.querySelector<HTMLButtonElement>('[data-heading-object="publications"]');
          if (!node || node.dataset.preview !== theme) return false;
          const svg = node.querySelector(`svg.heading-${theme}-art`)!;
          const preview = svg.getAnimations({ subtree: true });
          if (!preview.some(track => track.playState === "running")) return false;
          const before = node.getAttribute("aria-pressed");
          node.click();
          const active = svg.getAnimations({ subtree: true });
          return {
            before, after: node.getAttribute("aria-pressed"),
            cleared: !node.hasAttribute("data-preview"),
            continued: active.length === preview.length && active.every(track => preview.includes(track)),
          };
        }, theme, { timeout: 5000 });
        expect(await handoff.jsonValue()).toEqual({ before: "false", after: "true", cleared: true, continued: true });
        await handoff.dispose();
      } else {
        await expect(button).toHaveAttribute("data-preview", theme);
        await expect(button).toHaveAttribute("aria-pressed", "false");
        expect(await art.evaluate(svg => svg.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
      }
      // The 4.18s animation can end between the default poller's last sample
      // and its 5s timeout. Sample the final second for both assertions.
      await expect.poll(() => button.getAttribute("data-preview"),
        { intervals: [100, 250, 100], timeout: 5000 }).toBeNull();
      await expect.poll(() => art.evaluate(svg =>
        svg.getAnimations({ subtree: true }).some(track => track.playState === "running")
      ), { intervals: [100, 250, 100] }).toBe(false);
      if (theme === "night") {
        await expectNightRest(button, art, "publications");
        await takeAction(button, "night");
        await releaseDrawing(button, art);
        await expectNightRest(button, art, "publications");
      } else {
        await expect(button).toHaveAttribute("aria-pressed", String(takeOver));
      }
      await expect(art).toBeVisible();
    });
  }
}

test("stacked News on phones waits until visible and only plays once", { tag: "@layout" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/service/");
  await page.locator('nav a[href="/"]').click();
  const research = page.locator('[data-heading-object="research"]');
  const news = page.locator('[data-heading-object="news"]');
  await expect(research).toHaveAttribute("data-preview", "day");
  await expect(research).not.toHaveAttribute("data-preview");
  await expect(news).not.toBeInViewport();
  await expect(news).not.toHaveAttribute("data-preview");
  await news.scrollIntoViewIfNeeded();
  await expect(news).toHaveAttribute("data-preview", "day");
  await expect(news).not.toHaveAttribute("data-preview");
  await expect.poll(() => news.evaluate(button => button.getAnimations({ subtree: true }).length)).toBe(0);
  await research.scrollIntoViewIfNeeded();
  await news.scrollIntoViewIfNeeded();
  await page.waitForTimeout(310);
  await expect(news).not.toHaveAttribute("data-preview");
});

test("direct visits, reloads and reduced-motion navigation skip the preview", async ({ page }) => {
  await page.clock.install();
  const button = page.locator('[data-heading-object="publications"]');
  const expectRest = async () => {
    await expect(button).toBeEnabled();
    await page.clock.fastForward(900);
    await expect(button).not.toHaveAttribute("data-preview");
    await expect(button.locator("svg.heading-day-art")).toBeVisible();
    await expect(button).toHaveAttribute("aria-pressed", "false");
  };
  await page.goto("/publications/");
  await expectRest();
  await page.reload();
  await expectRest();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/service/");
  await page.locator('nav a[href="/publications/"]').click();
  await expectRest();
  await button.press("Space");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await button.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
});
