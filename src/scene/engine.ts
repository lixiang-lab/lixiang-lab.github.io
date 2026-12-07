import * as T from "three";
import { Blend, slower, type Tier } from "./state";
import { vertex, atmosphere, daylight, composite } from "./shaders";
const root = () => document.documentElement;
const offsets: Record<string, number> = {
  about: -0.45,
  experience: -0.38,
  publications: -0.32,
  service: -0.49,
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
  const paperTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2));
  mesh.frustumCulled = false;
  const screen = new T.Scene();
  screen.add(mesh);
  const cam = new T.Camera();
  const loader = new T.TextureLoader();
  const [stars, galaxyPreview] = await Promise.all([
    loader.loadAsync("/sky/bright-stars.png"),
    loader.loadAsync("/sky/galaxy-1024.webp"),
  ]);
  galaxyPreview.colorSpace = T.SRGBColorSpace;
  renderer.initTexture(galaxyPreview);
  let tier: Tier =
    innerWidth < 720
      ? "balanced"
      : innerWidth >= 1800 && outputType === T.HalfFloatType
        ? "cinematic"
        : "high";
  let gone = false,
    skyDirty = true,
    paperDirty = true,
    rectDirty = true,
    id = 0,
    last = 0,
    skyAt = -10000,
    slow = 0,
    frames = 0;

  const night = new Blend(theme()),
    camera = new Blend(offsets[root().dataset.page ?? "about"] ?? 0),
    clarity = new Blend(0);
  const viewport = new T.Vector2();
  let sceneSeconds = 0;
  const sky = uniforms({
    overview: galaxyPreview,
    galaxy: galaxyPreview,
    stars,
    galaxyRegion: new T.Vector4(0, 0, 1, 1),
    phase: 0,
    aspect: 1,
    cameraTurn: 0,
    detailMix: 0,
  });
  const pageNames = ["about", "experience", "publications", "service"];
  const lightTarget = new T.Vector4(0, 0, 0, 0);
  function targetPageLight() {
    const page = Math.max(0, pageNames.indexOf(root().dataset.page ?? "about"));
    lightTarget.set(0, 0, 0, 0).setComponent(page, 1);
  }
  targetPageLight();
  const paper = uniforms({
    marginEdges: new T.Vector2(),
    opticsTime: 0,
    scrollOffset: 0,
    pageLights: lightTarget.clone(),
    paper: new T.Color(getComputedStyle(root()).getPropertyValue("--day-paper").trim()).convertLinearToSRGB(),
    paperHeight: 0,
    size: viewport,
  });
  const post = uniforms({
    background: bg.texture,
    daylight: paperTarget.texture,
    marginEdges: paper.marginEdges.value,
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
  const paperMaterial = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: daylight,
    uniforms: paper,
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
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  let query: WebGLQuery | null = null;
  function resize() {
    viewportWidth = canvas.clientWidth;
    viewportHeight = canvas.clientHeight;
    // Keep DOM and typography at native resolution. The soft light and sky
    // behind them do not need a full-resolution pass on a 4K or HiDPI screen.
    const pixelBudget =
      tier === "balanced" ? 540_000 : tier === "high" ? 1_250_000 : 1_850_000;
    const scale = Math.sqrt(
      pixelBudget / Math.max(1, viewportWidth * viewportHeight),
    );
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, scale));
    renderer.setSize(viewportWidth, viewportHeight, false);
    const dims = renderer.getDrawingBufferSize(new T.Vector2());
    const skyScale = tier === "balanced" ? 0.78 : 0.94;
    bg.setSize(
      Math.max(1, Math.round(dims.x * skyScale)),
      Math.max(1, Math.round(dims.y * skyScale)),
    );
    paperTarget.setSize(
      Math.max(1, Math.round(dims.x * 0.65)),
      Math.max(1, Math.round(dims.y * 0.65)),
    );
    viewport.set(viewportWidth, viewportHeight);
    measureMargins();
    sky.aspect.value = viewportWidth / viewportHeight;
    const rem = parseFloat(getComputedStyle(root()).fontSize);
    paper.paperHeight.value = Math.min(46 * rem, Math.max(22 * rem, viewportHeight * .76));
    skyDirty = paperDirty = rectDirty = true;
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
    if (!frames) paper.marginEdges.value.copy(marginTarget);
  }
  function locate() {
    entries.forEach((e) => (e.rect = e.node.getBoundingClientRect()));
    lastScroll = scrollY;
    rectDirty = false;
  }
  function invalidate(background: boolean) {
    if (background) skyDirty = true;
    if (
      !id &&
      !document.hidden &&
      !gone &&
      !motion.matches &&
      tier !== "static"
    )
      id = requestAnimationFrame(draw);
  }
  let detail: T.Texture | null = null;
  let detailRequested = false;
  let detailFailed = false;
  let uploadPending = false;
  async function requestDetail() {
    detailRequested = true;
    const width = tier === "balanced" ? 2048 : 4096;
    try {
      const url = `/sky/galaxy-view-${width}.webp`;
      if (typeof createImageBitmap === "function") {
        const response = await fetch(url, { priority: "low" });
        if (!response.ok) throw Error("Galaxy detail unavailable");
        const image = await createImageBitmap(await response.blob(), {
          imageOrientation: "flipY",
          premultiplyAlpha: "none",
        });
        detail = new T.Texture(image);
        detail.needsUpdate = true;
      } else {
        detail = await loader.loadAsync(url);
      }
      detail.colorSpace = T.SRGBColorSpace;
      wake();
    } catch {
      // The overview remains live. A later theme selection can retry.
      detail = null;
      detailFailed = true;
    }
  }
  function queueDetailUpload(texture: T.Texture) {
    uploadPending = true;
    const upload = () => {
      uploadPending = false;
      const now = performance.now();
      if (
        document.hidden || gone || motion.matches || tier === "static" ||
        night.to !== 1 || night.active(now) || camera.active(now)
      ) return;
      renderer.initTexture(texture);
      sky.galaxy.value = texture;
      sky.galaxyRegion.value.set(.28125, .21875, .5625, .625);
      clarity.move(1, performance.now(), 640);
      wake(true);
    };
    // Large texture upload can block the GPU. Wait for idle after the animation,
    // and check again in case a new click or navigation arrived first.
    if ("requestIdleCallback" in window) requestIdleCallback(upload);
    else setTimeout(upload, 160);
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
    invalidate(true);
  }
  function bind() {
    measureMargins();
    targetPageLight();
    paperDirty = true;
    entries = Array.from(
      document.querySelectorAll<HTMLButtonElement>("[data-heading-object]"),
      (node) => ({
        node,
        rect: node.getBoundingClientRect(),
      }),
    );
    rectDirty = true;
    const next = offsets[root().dataset.page ?? "about"] ?? -0.45;
    if (camera.to !== next) {
      const now = performance.now();
      const distance = Math.abs(next - camera.at(now));
      // Blend normally scales time with distance. Even a very small turn should ease in.
      camera.move(next, now, 560 / Math.max(distance, 0.001));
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
    const refining = clarity.active(now);
    const transitioning = night.active(now) || camera.active(now) || refining;
    const skyInterval = tier === "balanced" ? 76 : 42;
    const minInterval = transitioning
      ? tier === "balanced"
        ? 30
        : 14
      : night.to === 1
        ? skyInterval
        : tier === "balanced"
          ? 65
          : 32;
    if (now - last < minInterval) {
      id = requestAnimationFrame(draw);
      return;
    }
    if (
      viewportWidth !== canvas.clientWidth ||
      viewportHeight !== canvas.clientHeight
    )
      resize();
    if (lastScroll !== scrollY) paperDirty = true;
    if (lastScroll !== scrollY || rectDirty) locate();
    const blend = night.at(now),
      changing = night.active(now),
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
    const active = changing || moving || refining;
    const seconds = Math.min(0.12, Math.max(0.001, (now - last) / 1000));
    const ease = 1 - Math.exp(-seconds * 9);
    paper.pageLights.value.lerp(lightTarget, ease);
    paper.marginEdges.value.lerp(marginTarget, ease);
    if (last) sceneSeconds += Math.min(now - last, 250) / 1000;
    const dt = now - last;
    if (last && active && dt < 300) {
      debug.frameMs.push(dt);
      if (debug.frameMs.length > 360) debug.frameMs.shift();
      slow = dt > 44 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 22) {
        slow = 0;
        updateTier(slower(tier));
        if ((tier as Tier) === "static") return;
      }
    }
    if (!active && blend === 1) {
      if (!detailRequested) void requestDetail();
      else if (detail && sky.galaxy.value !== detail && !uploadPending) {
        queueDetailUpload(detail);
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
    const turn = camera.at(now);
    if (
      !frames ||
      (blend > 0 && (skyDirty || moving || refining ||
        sky.detailMix.value !== clarity.to || now - skyAt >= skyInterval))
    ) {
      sky.phase.value = sceneSeconds;
      sky.cameraTurn.value = turn;
      sky.detailMix.value = clarity.at(now);
      renderer.setRenderTarget(bg);
      renderer.setClearColor(0, 1);
      renderer.clear();
      mesh.material = skyMaterial;
      renderer.render(screen, cam);
      skyAt = now;
      skyDirty = false;
    }
    // Reuse the most recent daylight frame while the two scenes crossfade.
    // Scrolling, resizing and navigating still refresh the daylight projection.
    if (blend < 1 && (!changing || paperDirty)) {
      paper.opticsTime.value = sceneSeconds;
      paper.scrollOffset.value = lastScroll;
      renderer.setRenderTarget(paperTarget);
      mesh.material = paperMaterial;
      renderer.render(screen, cam);
      paperDirty = false;
    }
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
    if (active || blend < 0.001) id = requestAnimationFrame(draw);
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
    if (next === 0) paperDirty = true;
    if (next === 1 && detailFailed) {
      detailFailed = false;
      detailRequested = false;
    }
    night.move(next, performance.now(), tier === "balanced" ? 650 : 1450);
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
  mesh.material = paperMaterial;
  await renderer.compileAsync(screen, cam);
  mesh.material = postMaterial;
  await renderer.compileAsync(screen, cam);
  night.move(theme(), performance.now(), 0);
  resize();
  bind();
}
