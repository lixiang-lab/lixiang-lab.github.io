import * as T from "three";
import { Blend, slower, type Tier } from "./state";
import { vertex, composite } from "./shaders";
import { opticalField, moteVertex, moteFragment } from "./margin-light";
import {
  atmosphere, starVertex, starFragment, meteorVertex, meteorFragment, starField, meteorPassing,
} from "./sky-field";
const root = () => document.documentElement;
const offsets: Record<string, number> = {
  about: -0.44,
  experience: -0.42,
  publications: -0.40,
  service: -0.45,
};
const theme = () =>
  (root().dataset.academicPreference ?? root().dataset.academicTheme) ===
  "night"
    ? 1
    : 0;
function displayTheme(night: boolean) {
  const next = night ? "night" : "day";
  if (root().dataset.academicTheme !== next)
    root().dataset.academicTheme = next;
}
function uniforms<V extends Record<string, unknown>>(values: V) {
  return Object.fromEntries(
    Object.entries(values).map(([k, value]) => [k, { value }]),
  ) as { [K in keyof V]: { value: V[K] } };
}
export async function start(canvas: HTMLCanvasElement) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
    premultipliedAlpha: true,
  });
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const outputType = gl.getExtension("EXT_color_buffer_float")
    ? T.HalfFloatType
    : T.UnsignedByteType;
  renderer.autoClear = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const bg = new T.WebGLRenderTarget(1, 1, {
    type: outputType,
    depthBuffer: false,
  });
  const particles = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const opticsTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const moteTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2));
  mesh.frustumCulled = false;
  const screen = new T.Scene();
  screen.add(mesh);
  const cam = new T.Camera();
  let tier: Tier =
    innerWidth < 720
      ? "balanced"
      : innerWidth >= 1800 && outputType === T.HalfFloatType
        ? "cinematic"
        : "high";
  let ready = false,
    gone = false,
    skyDirty = true,
    rectDirty = true,
    id = 0,
    last = 0,
    skyAt = -10000,
    hazeAt = -10000,
    opticsAt = -10000,
    slow = 0,
    frames = 0;

  const night = new Blend(theme()),
    camera = new Blend(offsets[root().dataset.page ?? "about"] ?? 0);
  const viewport = new T.Vector2();
  const readingEdges = new T.Vector2();
  let themeTime = 0;
  let sceneSeconds = 0;
  const sky = uniforms({ phase: 0, aspect: 1, cameraTurn: 0 });
  const pointScale = { value: 1 };
  const particleMaterial = {
    uniforms: { ...sky, pointScale },
    transparent: true,
    blending: T.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  };
  function pointGeometry(count: number) {
    const field = starField(count);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(field.positions, 3));
    geometry.setAttribute("variation", new T.BufferAttribute(field.variation, 2));
    return geometry;
  }
  const stars = new T.Points(pointGeometry(1900), new T.ShaderMaterial({
    ...particleMaterial,
    vertexShader: starVertex,
    fragmentShader: starFragment,
  }));
  const meteor = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    ...particleMaterial,
    vertexShader: meteorVertex,
    fragmentShader: meteorFragment,
  }));
  const skyParticles = new T.Scene();
  stars.frustumCulled = meteor.frustumCulled = false;
  skyParticles.add(stars, meteor);
  const pageNames = ["about", "experience", "publications", "service"];
  const lightTarget = new T.Vector4(0, 0, 0, 0);
  function targetPageLight() {
    const page = Math.max(0, pageNames.indexOf(root().dataset.page ?? "about"));
    lightTarget.set(0, 0, 0, 0).setComponent(page, 1);
  }
  targetPageLight();
  const optics = uniforms({
    opticsTime: 0,
    nightMix: 0,
    scenicMargin: 0,
    pageLights: lightTarget.clone(),
    paperHeight: 0,
    size: viewport,
  });
  const foreground = new T.Scene();
  const motes = new T.Points(pointGeometry(116), new T.ShaderMaterial({
    ...particleMaterial,
    uniforms: { ...optics, pointScale },
    vertexShader: moteVertex,
    fragmentShader: moteFragment,
  }));
  motes.frustumCulled = false;
  foreground.add(motes);
  const post = uniforms({
    background: bg.texture,
    nightParticles: particles.texture,
    optics: opticsTarget.texture,
    suspendedParticles: moteTarget.texture,
    marginEdges: readingEdges,
    paper: new T.Color(getComputedStyle(root()).getPropertyValue("--day-paper").trim()).convertLinearToSRGB(),
    size: viewport,
    holes: [new T.Vector4(), new T.Vector4()],
    night: 0,
    transit: 0,
    direction: 1,
  });
  const skyMaterial = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: atmosphere,
    uniforms: sky,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const opticsMaterial = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: opticalField,
    uniforms: optics,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const postMaterial = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: composite,
    uniforms: post,
    depthTest: false,
    depthWrite: false,
  });
  let entries: { node: HTMLButtonElement; rect: DOMRect }[] = [];
  let lastScroll = -1,
    viewportWidth = 0,
    viewportHeight = 0;
  const debug = {
    tier: tier as Tier,
    frames: 0,
    frameMs: [] as number[],
    gpuMs: [] as number[],
    contexts: 1,
  };
  Object.assign(window, { visualEngine: debug });
  let timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  let query: WebGLQuery | null = null;
  function resize() {
    viewportWidth = canvas.clientWidth;
    viewportHeight = canvas.clientHeight;
    // Keep DOM and typography at native resolution. The soft light and sky
    // behind them do not need a full-resolution pass on a 4K or HiDPI screen.
    const balanced = tier === "balanced";
    const pixelBudget =
      balanced ? 420_000 : tier === "high" ? 1_250_000 : 1_850_000;
    const scale = Math.sqrt(
      pixelBudget / Math.max(1, viewportWidth * viewportHeight),
    );
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, scale));
    renderer.setSize(viewportWidth, viewportHeight, false);
    const dims = renderer.getDrawingBufferSize(new T.Vector2());
    // Resolve the point lights separately so the coarser fog pass cannot blur them.
    const particleScale = balanced ? 0.80 : 0.94;
    const fogBudget = balanced ? 69_000 : 180_000;
    const hazeScale = Math.min(0.56, Math.sqrt(fogBudget / Math.max(1, dims.x * dims.y)));
    bg.setSize(
      Math.max(1, Math.round(dims.x * hazeScale)),
      Math.max(1, Math.round(dims.y * hazeScale)),
    );
    particles.setSize(
      Math.max(1, Math.round(dims.x * particleScale)),
      Math.max(1, Math.round(dims.y * particleScale)),
    );
    moteTarget.setSize(particles.width, particles.height);
    pointScale.value = particles.height / Math.max(1, viewportHeight);
    const opticsScale = balanced ? 0.55 : 0.65;
    opticsTarget.setSize(
      Math.max(1, Math.round(dims.x * opticsScale)),
      Math.max(1, Math.round(dims.y * opticsScale)),
    );
    viewport.set(viewportWidth, viewportHeight);
    measureMargins();
    sky.aspect.value = viewportWidth / viewportHeight;
    const rem = parseFloat(getComputedStyle(root()).fontSize);
    // Use the site's common reading width to frame the scene. Route-specific
    // text widths only affect the separate reading contrast mask.
    const layout = document.querySelector(".academic-layout");
    const main = document.getElementById("main");
    const readingWidth = layout && getComputedStyle(layout).getPropertyValue("--academic-reading-width").trim();
    const maxReading = readingWidth
      ? parseFloat(readingWidth) * (readingWidth.endsWith("rem") ? rem : 1)
      : viewportWidth;
    const padding = main ? parseFloat(getComputedStyle(main).paddingLeft) : 0;
    optics.scenicMargin.value = Math.max(padding, (viewportWidth - maxReading) * 0.5);
    optics.paperHeight.value = Math.min(50 * rem, Math.max(25 * rem, viewportHeight * .81));
    opticsAt = -10000;
    skyDirty = rectDirty = true;
  }
  const marginTarget = new T.Vector2();
  function measureMargins() {
    const main = document.getElementById("main");
    if (!main) return;
    const box = main.getBoundingClientRect(),
      style = getComputedStyle(main);
    marginTarget.set(
      box.left + parseFloat(style.paddingLeft),
      box.right - parseFloat(style.paddingRight),
    );
    if (!frames) readingEdges.copy(marginTarget);
  }
  function locate() {
    entries.forEach((e) => (e.rect = e.node.getBoundingClientRect()));
    lastScroll = scrollY;
    rectDirty = false;
  }
  function invalidate(background: boolean) {
    if (background) skyDirty = true;
    if (
      ready &&
      !id &&
      !document.hidden &&
      !gone &&
      !motion.matches &&
      tier !== "static"
    )
      id = requestAnimationFrame(draw);
  }
  function updateTier(next: Tier) {
    tier = next;
    root().dataset.quality = tier;
    debug.tier = next;
    if (next === "static") {
      clearFold();
      root().style.removeProperty("--glass-night");
      delete root().dataset.rendering;
      displayTheme(theme() === 1);
      return;
    }
    resize();
  }
  function bind() {
    measureMargins();
    targetPageLight();
    entries = Array.from(
      document.querySelectorAll<HTMLButtonElement>("[data-heading-object]"),
      (node) => ({
        node,
        rect: node.getBoundingClientRect(),
      }),
    );
    rectDirty = true;
    const next = offsets[root().dataset.page ?? "about"] ?? offsets.about;
    if (camera.to !== next) {
      const now = performance.now();
      const distance = Math.abs(next - camera.at(now));
      // Blend normally scales time with distance. Even a very small turn should ease in.
      camera.move(next, now, 900 / Math.max(distance, 0.001));
    }
    root().dataset.quality = tier;
    invalidate(true);
  }
  function clearFold() {
    for (const { node } of entries) {
      if (!node.hasAttribute("data-folding")) continue;
      node.removeAttribute("data-folding");
      node.style.removeProperty("--fold-scale");
      node.style.removeProperty("--fold-angle");
      node.style.removeProperty("--fold-opacity");
    }
  }
  function draw(now: number) {
    id = 0;
    if (document.hidden || gone || motion.matches || tier === "static") return;
    const transitioning = night.active(themeTime) || camera.active(now);
    const shootingStar = night.to === 1 && meteorPassing(sceneSeconds);
    const skyInterval = tier === "balanced" ? 48 : 31;
    const minInterval = transitioning || shootingStar
      ? tier === "balanced"
        ? 30
        : 14
      : night.to === 1
        ? skyInterval
        : tier === "balanced"
          ? 48
          : 31;
    if (now - last < minInterval) {
      id = requestAnimationFrame(draw);
      return;
    }
    if (
      viewportWidth !== canvas.clientWidth ||
      viewportHeight !== canvas.clientHeight
    )
      resize();
    if (lastScroll !== scrollY || rectDirty) locate();
    // Let a slow or cold graphics frame delay the visual transition rather
    // than skipping over its intermediate background and ink colors.
    if (last && night.active(themeTime)) themeTime += Math.min(now - last, 52);
    const blend = night.at(themeTime),
      changing = night.active(themeTime),
      moving = camera.active(now);
    const visible = entries.filter(
      (e) => e.rect.bottom > 0 && e.rect.top < viewportHeight,
    );
    // Switch ink when the rendered sky crosses reading luminance, including reversals.
    const glassMix = 1 - (1 - blend) ** 1.55;
    if (changing || root().style.getPropertyValue("--glass-night"))
      root().style.setProperty("--glass-night", changing ? (100 * glassMix).toFixed(1) + "%" : "");
    displayTheme(glassMix >= 0.55);
    if (changing && tier !== "balanced" && viewportWidth >= 720) {
      // Pose the original art from the same clock that drives the lens and ink.
      // Either direction passes through the invisible pose at the theme change.
      const distance = Math.min(
        1,
        Math.abs(glassMix - 0.55) / (glassMix < 0.55 ? 0.55 : 0.45),
      );
      const ease = distance * distance * (3 - 2 * distance);
      const spin = (glassMix < 0.55 ? 62 : -96) * (1 - ease);
      const rebound =
        distance > 0.45
          ? Math.sin(((distance - 0.45) / 0.55) * Math.PI) * 0.1
          : 0;
      for (const { node } of visible) {
        node.dataset.folding = "";
        node.style.setProperty("--fold-angle", spin.toFixed(2) + "deg");
        node.style.setProperty(
          "--fold-scale",
          [
            (ease + rebound).toFixed(3),
            (ease * ease + rebound).toFixed(3),
          ].join(" "),
        );
        node.style.setProperty(
          "--fold-opacity",
          String(Math.min(1, distance * 5)),
        );
      }
    } else clearFold();
    const active = changing || moving;
    const seconds = Math.min(0.12, Math.max(0.001, (now - last) / 1000));
    const ease = 1 - Math.exp(-seconds * 9);
    optics.pageLights.value.lerp(lightTarget, 1 - Math.exp(-seconds * 4));
    readingEdges.lerp(marginTarget, ease);
    if (last) sceneSeconds += Math.min(now - last, 250) / 1000;
    const dt = now - last;
    if (last && active && dt < 300) {
      debug.frameMs.push(dt);
      if (debug.frameMs.length > 360) debug.frameMs.shift();
      // Keep the reduced-cost renderer live on slower devices. Its cadence
      // never targets the same frame interval as the desktop tiers.
      const slowFrame = tier === "balanced" ? 85 : 44;
      slow = dt > slowFrame ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 22) {
        slow = 0;
        updateTier(slower(tier));
        if ((tier as Tier) === "static") return;
      }
    }
    if (
      timer &&
      query &&
      gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)
    ) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        debug.gpuMs.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
        if (debug.gpuMs.length > 120) debug.gpuMs.shift();
      }
      gl.deleteQuery(query);
      query = null;
    }
    const sample = timer && !query && frames % 12 === 0;
    if (sample) {
      query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    }
    if (blend > 0) {
      sky.phase.value = sceneSeconds;
      sky.cameraTurn.value = camera.at(now);
      if (skyDirty || now - hazeAt >= (tier === "balanced" ? 155 : 100)) {
        renderer.setRenderTarget(bg);
        mesh.material = skyMaterial;
        renderer.render(screen, cam);
        hazeAt = now;
      }
      if (skyDirty || active || shootingStar || now - skyAt >= skyInterval) {
        renderer.setRenderTarget(particles);
        renderer.setClearColor(0, 0);
        renderer.clear();
        renderer.render(skyParticles, cam);
        skyAt = now;
      }
      skyDirty = false;
    }
    optics.opticsTime.value = sceneSeconds;
    optics.nightMix.value = blend;
    // The broad, low-frequency light can update less often than the motes,
    // stars and theme blend on the balanced tier.
    if (tier !== "balanced" || now - opticsAt >= 64) {
      renderer.setRenderTarget(opticsTarget);
      mesh.material = opticsMaterial;
      renderer.render(screen, cam);
      opticsAt = now;
    }
    renderer.setRenderTarget(moteTarget);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(foreground, cam);
    post.holes.value.forEach((v: T.Vector4) => v.set(-300, -300, 0, 0));
    for (const [i, e] of visible.entries()) {
      const r = e.rect,
        x = r.left,
        y = viewportHeight - r.bottom;
      if (i < 2)
        post.holes.value[i].set(
          x + r.width / 2,
          y + r.height / 2,
          r.width * 0.43,
          0,
        );
    }
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, viewportWidth, viewportHeight);
    post.night.value = blend;
    post.transit.value = changing ? Math.sin(Math.PI * blend) ** 1.35 : 0;
    post.direction.value = night.to ? 1 : -1;
    mesh.material = postMaterial;
    renderer.render(screen, cam);
    if (sample) gl.endQuery(timer.TIME_ELAPSED_EXT);
    root().dataset.rendering = "";
    debug.frames = ++frames;
    last = now;
    if (active || shootingStar || blend < 0.001) id = requestAnimationFrame(draw);
    else if (!document.hidden) {
      clearTimeout(idle);
      idle = setTimeout(() => invalidate(false), minInterval);
    }
  }
  let idle: ReturnType<typeof setTimeout>;
  const wake = (background = false) => {
    clearTimeout(idle);
    invalidate(background);
  };
  document.addEventListener("visual:theme", () => {
    const next = theme();
    night.move(next, themeTime, tier === "balanced" ? 650 : 1450);
    wake(true);
  });
  document.addEventListener("astro:after-swap", bind);
  addEventListener("resize", () => {
    rectDirty = true;
    wake(true);
  });
  addEventListener(
    "scroll",
    () => {
      rectDirty = true;
      wake();
    },
    { passive: true },
  );
  const observer = new ResizeObserver(() => {
    measureMargins();
    rectDirty = true;
    wake();
  });
  function watch() {
    observer.disconnect();
    const el = document.querySelector("#main");
    if (el) observer.observe(el);
  }
  document.addEventListener("astro:after-swap", watch);
  watch();
  document.addEventListener("visibilitychange", () => {
    clearTimeout(idle);
    cancelAnimationFrame(id);
    id = 0;
    last = 0;
    if (!document.hidden) wake(true);
  });
  canvas.addEventListener("webglcontextlost", (ev) => {
    ev.preventDefault();
    gone = true;
    query = null;
    root().dataset.quality = "static";
    root().style.removeProperty("--glass-night");
    clearFold();
    delete root().dataset.rendering;
    displayTheme(theme() === 1);
    clearTimeout(idle);
    cancelAnimationFrame(id);
    id = 0;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    gone = false;
    last = 0;
    slow = 0;
    timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (tier === "static") {
      tier = "balanced";
      debug.tier = tier;
    }
    resize();
    bind();
  });
  motion.addEventListener("change", () => {
    if (motion.matches) {
      last = 0;
      clearFold();
      root().style.removeProperty("--glass-night");
      delete root().dataset.rendering;
      displayTheme(theme() === 1);
      clearTimeout(idle);
      cancelAnimationFrame(id);
      id = 0;
    } else {
      wake(true);
    }
  });
  mesh.material = skyMaterial;
  await renderer.compileAsync(screen, cam);
  mesh.material = opticsMaterial;
  await renderer.compileAsync(screen, cam);
  mesh.material = postMaterial;
  await renderer.compileAsync(screen, cam);
  await renderer.compileAsync(skyParticles, cam);
  await renderer.compileAsync(foreground, cam);
  night.move(theme(), themeTime, 0);
  resize();
  // Layout observers may fire during shader compilation. Start producing
  // visible frames only after the initial theme has been committed.
  ready = true;
  bind();
}
