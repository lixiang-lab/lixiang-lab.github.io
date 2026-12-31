import * as T from "three";
import { advanceFrame, Blend, slower, type Tier } from "./state";
import { vertex, composite } from "./shaders";
import { opticalField } from "./margin-light";
import {
  atmosphere, starVertex, starFragment, starField,
} from "./sky-field";
const root = () => document.documentElement;
const offsets: Record<string, number> = {
  about: -0.44,
  experience: -0.435,
  publications: -0.431,
  service: -0.443,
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
export async function start(
  canvas: HTMLCanvasElement,
  setExposure: Window["academicDial"]["setExposure"],
  waitUntilQuiet?: () => Promise<void>,
) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const skyLayer = canvas.parentElement!;
  // The canvas and its initial still are one persistent pair, also across
  // Astro swaps. Only the canvas fades. A theme click must not cancel it.
  let handoff = 0;
  function finishHandoff() {
    clearTimeout(handoff);
    delete skyLayer.dataset.skyStart;
  }
  canvas.addEventListener("transitionend", event => {
    if (event.propertyName === "opacity") finishHandoff();
  });
  function showStill() {
    finishHandoff();
    delete root().dataset.rendering;
  }
  function showCanvas() {
    skyLayer.dataset.skyStart = root().dataset.academicTheme;
    root().dataset.rendering = "";
    // A restored document or zero-duration transition may omit transitionend.
    handoff = window.setTimeout(finishHandoff, 550);
  }
  // On synchronous WebGL ports, context creation, driver setup and first
  // use of a program can each take a frame. Give the browser a paint and
  // an input turn between stages, leaving the existing sky in control.
  const noIdle = !("requestIdleCallback" in window);
  async function yieldToInput() {
    await new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    await waitUntilQuiet?.();
  }
  const options = {
    alpha: true,
    // All passes use screen coordinates, including the additive stars.
    depth: false,
    antialias: false,
    powerPreference: "low-power",
    premultipliedAlpha: true,
  } as const;
  const context = canvas.getContext("webgl2", options) as WebGL2RenderingContext | null;
  if (!context) throw new Error("WebGL 2 is unavailable");
  const gl = context;
  if (noIdle) await yieldToInput();
  const renderer = new T.WebGLRenderer({ canvas, context: gl, ...options });
  const staged = noIdle || !renderer.extensions.has("KHR_parallel_shader_compile");
  if (staged) await yieldToInput();
  const outputType = gl.getExtension("EXT_color_buffer_float")
    ? T.HalfFloatType
    : T.UnsignedByteType;
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const bg = new T.WebGLRenderTarget(1, 1, {
    type: outputType,
    depthBuffer: false,
  });
  const particles = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const opticsTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  // A single oversized triangle covers every pixel once, without helper
  // fragments along the diagonal of each full-screen pass.
  const triangle = new T.BufferGeometry();
  triangle.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triangle.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mesh = new T.Mesh(triangle);
  mesh.frustumCulled = false;
  const screen = new T.Scene();
  screen.add(mesh);
  const cam = new T.Camera();
  const touch = matchMedia("(pointer: coarse)");
  const compact = () => innerWidth < 720 || (touch.matches && Math.min(innerWidth, innerHeight) < 540);
  const viewportTier = (): Tier =>
    compact()
      ? "balanced"
      : !touch.matches && Math.max(innerWidth, innerHeight) >= 1800 && outputType === T.HalfFloatType
        ? "cinematic"
        : "high";
  let tier = viewportTier();
  let capped = false;
  let ready = false,
    gone = false,
    skyDirty = true,
    resizePending = false,
    id = 0,
    last = 0,
    skyAt = -10000,
    hazeAt = -10000,
    hasCirrus = false,
    opticsAt = -10000,
    slow = 0,
    wasActive = false,
    frames = 0;

  const night = new Blend(theme()),
    camera = new Blend(offsets[root().dataset.page ?? "about"] ?? offsets.about);
  const viewport = new T.Vector2();
  const readingEdges = new T.Vector2();
  let themeTime = 0;
  let daylightPath: (phase: number) => number = () => 0;
  let sceneSeconds = 0;
  let windSeconds = 0;
  let routeTime = 0;
  let steadyUntil = 0;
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
  const stars = new T.Points(pointGeometry(2650), new T.ShaderMaterial({
    ...particleMaterial,
    vertexShader: starVertex,
    fragmentShader: starFragment,
  }));
  const skyParticles = new T.Scene();
  stars.frustumCulled = false;
  skyParticles.add(stars);
  // Fixed shader channels. New routes share the About light until given their own.
  const pageNames = ["about", "experience", "publications", "service"];
  const lightTarget = new T.Vector4(0, 0, 0, 0);
  function targetPageLight() {
    const page = Math.max(0, pageNames.indexOf(root().dataset.page ?? "about"));
    lightTarget.set(0, 0, 0, 0).setComponent(page, 1);
  }
  targetPageLight();
  const optics = uniforms({
    opticsTime: 0,
    scenicMargin: 0,
    pageLights: lightTarget.clone(),
    size: viewport,
  });
  const post = uniforms({
    background: bg.texture,
    nightParticles: particles.texture,
    optics: opticsTarget.texture,
    marginEdges: readingEdges,
    paper: new T.Color(getComputedStyle(root()).getPropertyValue("--day-paper").trim()).convertLinearToSRGB(),
    size: viewport,
    night: 0,
    dawn: 0,
  });
  const skyMaterial = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: atmosphere,
    uniforms: { ...sky, night: post.night },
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
  let viewportWidth = 0,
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
    resizePending = false;
    viewportWidth = Math.max(1, canvas.clientWidth);
    viewportHeight = Math.max(1, canvas.clientHeight);
    const next = viewportTier();
    if (!capped || next === "balanced") {
      debug.tier = tier = next;
      root().dataset.quality = tier;
    }
    // Keep DOM and typography at native resolution. The soft light and sky
    // behind them do not need a full-resolution pass on a 4K or HiDPI screen.
    const balanced = tier === "balanced";
    // A wider screen after rotation uses the remaining stars of the same
    // seeded field. Never reallocate the geometry on a viewport change.
    stars.geometry.setDrawRange(0, balanced ? 1740 : 2650);
    const tablet = touch.matches && !compact();
    const pixelBudget = balanced ? 420_000 : tablet ? 780_000
      : tier === "high" ? 1_250_000 : 1_850_000;
    const scale = Math.sqrt(
      pixelBudget / Math.max(1, viewportWidth * viewportHeight),
    );
    // setPixelRatio alone reallocates the old canvas size before the new
    // dimensions arrive. Update the drawing buffer and viewport together.
    renderer.setDrawingBufferSize(viewportWidth, viewportHeight, Math.min(devicePixelRatio, 1.5, scale));
    const dims = renderer.getDrawingBufferSize(new T.Vector2());
    // Resolve the point lights separately so the coarser fog pass cannot blur them.
    const particleScale = balanced ? 0.80 : tablet ? 0.85 : 0.94;
    const fogBudget = balanced ? 69_000 : tablet ? 99_000 : 180_000;
    const hazeScale = Math.min(0.56, Math.sqrt(fogBudget / Math.max(1, dims.x * dims.y)));
    bg.setSize(
      Math.max(1, Math.round(dims.x * hazeScale)),
      Math.max(1, Math.round(dims.y * hazeScale)),
    );
    particles.setSize(
      Math.max(1, Math.round(dims.x * particleScale)),
      Math.max(1, Math.round(dims.y * particleScale)),
    );
    pointScale.value = particles.height / Math.max(1, viewportHeight);
    // Only low-frequency light and penumbrae are sampled from this buffer.
    const opticsScale = balanced ? 0.28 : tablet ? 0.30 : 0.38;
    opticsTarget.setSize(
      Math.max(1, Math.round(dims.x * opticsScale)),
      Math.max(1, Math.round(dims.y * opticsScale)),
    );
    viewport.set(viewportWidth, viewportHeight);
    measureMargins();
    sky.aspect.value = viewportWidth / viewportHeight;
    opticsAt = -10000;
    skyDirty = true;
  }
  const marginTarget = new T.Vector2();
  const marginFrom = new T.Vector2();
  const lightFrom = lightTarget.clone();
  const edges = new Blend(1);
  const daylight = new Blend(1);
  function measureMargins() {
    const main = document.getElementById("main");
    if (!main) return;
    const box = main.getBoundingClientRect(),
      style = getComputedStyle(main);
    const left = box.left + parseFloat(style.paddingLeft);
    const right = box.right - parseFloat(style.paddingRight);
    if (left === marginTarget.x && right === marginTarget.y) return;
    marginTarget.set(left, right);
    if (!frames) readingEdges.copy(marginTarget);
    else {
      marginFrom.copy(readingEdges);
      edges.restart(routeTime, 1160);
    }
  }
  function invalidate(background: boolean) {
    if (background) skyDirty = true;
    if (
      ready &&
      !id &&
      !document.hidden &&
      !gone &&
      !motion.matches
    )
      id = requestAnimationFrame(draw);
  }
  function updateTier(next: Tier) {
    capped = true;
    tier = next;
    root().dataset.quality = tier;
    debug.tier = next;
    resize();
  }
  function bind() {
    const previous = lightTarget.clone();
    targetPageLight();
    if (!lightTarget.equals(previous)) {
      if (!frames) optics.pageLights.value.copy(lightTarget);
      else {
        lightFrom.copy(optics.pageLights.value);
        daylight.restart(routeTime, 1240);
      }
    }
    const next = offsets[root().dataset.page ?? "about"] ?? offsets.about;
    if (camera.to !== next) {
      const distance = Math.abs(next - camera.at(routeTime));
      // Blend normally scales time with distance. Even a very small turn should ease in.
      camera.move(next, routeTime, 780 / Math.max(distance, 0.001));
    }
    root().dataset.quality = gone || motion.matches ? "static" : tier;
    // A route change starts from the exact previous pose. Reuse the warm
    // sky buffers on the swap frame. Resize and context restoration clear them.
    invalidate(false);
  }
  function draw(now: number) {
    id = 0;
    if (document.hidden || gone || motion.matches ||
        root().hasAttribute("data-sky-fallback")) return;
    // Reading clientWidth on each draw forces layout after a navigation
    // or a text-colour change. Only resize when the viewport invalidates.
    if (resizePending) resize();
    const dissolving = night.active(themeTime);
    const moving = camera.active(routeTime);
    const turning = edges.active(routeTime) || moving ||
      ((dissolving || night.to === 0) && daylight.active(routeTime));
    // Text, glass and the final sky share every presented frame. During
    // a touch navigation the slow source fields can reuse their own frames.
    const mobile = touch.matches || tier === "balanced";
    // A page turn can overlap dusk. Sample the slow fields separately
    // from the display-rate colour pass even while the camera is moving.
    if (!last) slow = 0;
    const reuse = dissolving || (turning && slow >= 3);
    const skyInterval = reuse ? 64 : mobile ? 48 : 31;
    const lightInterval = reuse ? 64 : turning ? (mobile ? 29 : 0) : mobile ? 44 : 28;
    // Composite every frame during the dissolve, reusing slow-moving textures.
    const minInterval = dissolving ? 0 : turning
      ? tier === "balanced" ? 15 : 10
      : night.to === 1 ? skyInterval : lightInterval;
    // resize() clears the default framebuffer. Repaint in the same frame.
    if (!skyDirty && now - last < minInterval) {
      id = requestAnimationFrame(draw);
      return;
    }
    // Keep the ink and the sky on the same frame after a slow swap.
    // The reading edge travels farther than the colour front, so give
    // it a smaller step. Neither clock holds up navigation or input.
    const dt = last ? Math.max(0, now - last) : 0;
    if (dissolving) {
      // Scale the maximum phase step with a full sunrise or sunset. Short
      // reversals cover less colour distance and can keep a normal cadence.
      const step = Math.max(32, night.duration * .07);
      themeTime = advanceFrame(themeTime, now, dt, step);
    }
    routeTime = turning ? advanceFrame(routeTime, now, dt, 46) : now;
    // The wind has its own clock. Never accelerate the branches on a click.
    windSeconds += Math.min(dt, 80) / 1000;
    sceneSeconds += Math.min(dt, turning || dissolving ? 34 : 75) / 1000;
    const phase = night.at(themeTime);
    const dawn = daylightPath(phase);
    const blend = window.academicDial.exposure(phase, dawn);
    const changing = night.active(themeTime);
    // Switch ink when the rendered sky crosses reading luminance, including reversals.
    if (changing) setExposure(blend, dawn);
    else if (root().style.getPropertyValue("--glass-night")) setExposure();
    displayTheme(blend >= 0.55);
    const active = changing || turning;
    optics.pageLights.value.lerpVectors(lightFrom, lightTarget, daylight.at(routeTime));
    readingEdges.lerpVectors(marginFrom, marginTarget, edges.at(routeTime));
    optics.scenicMargin.value = Math.max(0, Math.min(readingEdges.x, viewportWidth - readingEdges.y));
    if (last && active && dt < 300) {
      debug.frameMs.push(dt);
      if (debug.frameMs.length > 360) debug.frameMs.shift();
      // Keep the full wake interval in diagnostics. Only consecutive
      // motion frames measure load, since idle draws deliberately wait.
      if (wasActive) {
        const slowFrame = tier === "balanced" ? 85 : 44;
        slow = dt > slowFrame ? slow + 1 : Math.max(0, slow - 1);
      }
    } else if (!active && now >= steadyUntil) {
      // A short stall must not slow the resting sky or the next gesture.
      // Defer any lasting tier change until the motion has settled.
      if (slow > 22 && tier !== "balanced") updateTier(slower(tier));
      slow = 0;
    }
    wasActive = active;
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
    post.night.value = blend;
    post.dawn.value = dawn;
    // A resize or context restore discards both night textures, even in
    // daylight. Rebuild them before a click can reach the first twilight.
    // Cirrus first contributes at .16 at dusk and later at dawn. Fill its
    // alpha channel just ahead of the light, never on the first click.
    const cirrus = blend > .01 && blend < .98;
    const refreshHaze = skyDirty || (blend > .08 && ((cirrus && !hasCirrus) ||
      now - hazeAt >= (changing ? 180 : tier === "balanced" ? 155 : 100)));
    // Don't bunch the three source passes onto one late frame. Keep the
    // live composite and text on every frame, and never defer a lost texture.
    const refreshLight = opticsAt < 0 || (blend < .68 && now - opticsAt >= lightInterval &&
      !(reuse && refreshHaze && now - opticsAt < lightInterval * 2));
    // Stagger the first particle clear and draw on a free frame before
    // the .32 composite threshold. A late frame can still draw all passes.
    const prepareStars = blend > .25 && blend <= .32 && night.to === 1 &&
      !refreshLight && !refreshHaze && now - skyAt >= skyInterval;
    const refreshStars = skyDirty || prepareStars || (blend > .32 &&
      ((moving && !mobile && !reuse) || now - skyAt >= skyInterval) &&
      !(reuse && (refreshLight || refreshHaze) && now - skyAt < skyInterval * 2));
    if (refreshHaze || refreshStars) {
      sky.phase.value = sceneSeconds;
      sky.cameraTurn.value = camera.at(routeTime);
      if (refreshHaze) {
        renderer.setRenderTarget(bg);
        mesh.material = skyMaterial;
        renderer.render(screen, cam);
        hazeAt = now;
        hasCirrus = cirrus;
      }
      if (refreshStars) {
        renderer.setRenderTarget(particles);
        renderer.clear(true, false, false);
        renderer.render(skyParticles, cam);
        skyAt = now;
      }
      skyDirty = false;
    }
    // Above .68 even the lowest part of the sky no longer uses the window.
    if (refreshLight) {
      optics.opticsTime.value = windSeconds;
      renderer.setRenderTarget(opticsTarget);
      mesh.material = opticsMaterial;
      renderer.render(screen, cam);
      opticsAt = now;
    }
    renderer.setRenderTarget(null);
    mesh.material = postMaterial;
    renderer.render(screen, cam);
    if (sample) gl.endQuery(timer.TIME_ELAPSED_EXT);
    if (!root().hasAttribute("data-rendering")) showCanvas();
    debug.frames = ++frames;
    last = now;
    // Stay on rAF while navigation is pending. Until the route actually
    // changes, wind and starlight keep their normal sampling cadence.
    if (active || now < steadyUntil) id = requestAnimationFrame(draw);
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
    if (gone || motion.matches || !ready || !root().hasAttribute("data-rendering")) {
      night.from = night.to = next;
      wake(true);
      return;
    }
    // Reverse from the last presented colour, even if a frame is late.
    night.move(next, themeTime, distance => window.academicDial.travelTime(distance, !next));
    night.start = themeTime = performance.now();
    daylightPath = window.academicDial.daylightPath(night.from, next, post.dawn.value);
    wake();
  });
  document.addEventListener("visual:departure", () => {
    // Leave idle cadence while the old page is still visible.
    steadyUntil = performance.now() + 545;
    wake();
  });
  document.addEventListener("astro:after-swap", bind);
  addEventListener("resize", () => {
    resizePending = true;
    wake();
  });
  const observer = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (target === canvas && (Math.round(contentRect.width) !== viewportWidth ||
          Math.round(contentRect.height) !== viewportHeight)) resizePending = true;
    }
    measureMargins();
    window.academicDial.remeasure();
    wake();
  });
  function watch() {
    observer.disconnect();
    observer.observe(canvas);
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
    if (document.hidden && root().hasAttribute("data-rendering") && night.active(themeTime)) {
      night.from = night.to = theme();
      setExposure();
      // A tab can be restored before its next canvas frame is submitted.
      // Keep the matching still in front of the unfinished twilight frame.
      showStill();
      displayTheme(theme() === 1);
    } else if (!document.hidden) wake(true);
  });
  canvas.addEventListener("webglcontextlost", (ev) => {
    ev.preventDefault();
    gone = true;
    night.from = night.to = theme();
    query = null;
    root().dataset.quality = "static";
    setExposure();
    showStill();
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
    resize();
    bind();
  });
  motion.addEventListener("change", () => {
    if (motion.matches) {
      root().dataset.quality = "static";
      last = 0;
      night.from = night.to = theme();
      setExposure();
      showStill();
      displayTheme(theme() === 1);
      clearTimeout(idle);
      cancelAnimationFrame(id);
      id = 0;
    } else {
      root().dataset.quality = tier;
      wake(true);
    }
  });
  // Allocate the final texture sizes once. Without parallel compilation,
  // compileAsync alone still leaves uniform discovery and the first draw
  // of every program for one frame. Build each real layer separately in
  // that case. Only the final composite ever touches the visible canvas.
  resize();
  const passes = [
    { target: bg, material: skyMaterial },
    { target: particles, material: null },
    { target: opticsTarget, material: opticsMaterial },
    { target: null, material: postMaterial },
  ];
  const linking: Promise<unknown>[] = [];
  if (staged) {
    skyDirty = false;
    await yieldToInput();
  }
  for (const { target, material } of passes) {
    renderer.setRenderTarget(target);
    if (material) mesh.material = material;
    const scene = material ? screen : skyParticles;
    const program = renderer.compileAsync(scene, cam);
    if (!staged) {
      linking.push(program);
      continue;
    }
    await program;
    await yieldToInput();
    if (target && !gone && !motion.matches) {
      sky.cameraTurn.value = camera.to;
      optics.scenicMargin.value = Math.max(0, Math.min(readingEdges.x, viewportWidth - readingEdges.y));
      if (target === particles) renderer.clear(true, false, false);
      renderer.render(scene, cam);
      await yieldToInput();
    }
  }
  await Promise.all(linking);
  if (staged && !skyDirty && !resizePending && !gone && !motion.matches)
    hazeAt = skyAt = opticsAt = performance.now();
  night.from = night.to = theme();
  // Layout observers may fire during shader compilation. Start producing
  // visible frames only after the initial theme has been committed.
  ready = true;
  bind();
}
