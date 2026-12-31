const svgNS = "http://www.w3.org/2000/svg";

function element(tag: string, attributes: Record<string, string>) {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
}

// One bevel profile drives both refraction and the narrow reflection of the
// upper-left window. The two maps are static until the control changes size.
function lensMap(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // These tiny lookup tables are read back twice and are never displayed.
  // CPU backing avoids a synchronous GPU readback on the first page paint.
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const pixels = context.createImageData(width, height);
  const rim = context.createImageData(width, height);
  const radius = Math.min(width, height) / 2;
  const bevel = Math.min(7, radius * 0.32);
  const strength = bevel * 0.92;
  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - height / 2;
    const ny = dy - Math.max(radius - height / 2, Math.min(height / 2 - radius, dy));
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - width / 2;
      const nx =
        dx - Math.max(radius - width / 2, Math.min(width / 2 - radius, dx));
      const i = 4 * (y * width + x);
      pixels.data[i] = pixels.data[i + 1] = 128;
      pixels.data[i + 3] = 255;
      const length = Math.hypot(nx, ny);
      const edge = radius - length;
      // Leave the flat face undisturbed. Ease into the curved rim at both ends.
      if (edge < 0 || edge >= bevel) continue;
      const t = 1 - edge / bevel;
      const sinTheta = 0.97 * t * t * (3 - 2 * t);
      const shift =
        Math.tan(Math.asin(sinTheta) - Math.asin(sinTheta / 1.47)) /
        Math.max(1, length);
      pixels.data[i] = 128 - 126 * nx * shift;
      pixels.data[i + 1] = 128 - 126 * ny * shift;

      // A softer, dimmer echo of the source appears on the opposite lip.
      // The normal, not the bounding rectangle, carries it around each end.
      const facing = -(0.6 * nx + 0.8 * ny) / length;
      const direct = facing > 0;
      const span = (x / width - (direct ? 0.21 : 0.84)) / (direct ? 0.22 : 0.16);
      const source = 0.09 + 0.91 / (1 + span * span);
      const facet = (sinTheta - 0.81) * 6;
      // Resolve the reflected window and its broader return in the same
      // map, so a glass surface only needs one alpha composite per frame.
      const crest = (direct ? 1.46 : 1.13) * t / (1 + facet * facet);
      const returnLight = (direct ? .32 : .24) * sinTheta * (1 - sinTheta) * 3;
      const shine = Math.min(1, facing * facing * source * (crest + returnLight));
      const shade = (0.18 - 0.06 * facing) * sinTheta * (1 - shine);
      const alpha = shine + shade;
      if (alpha < 1 / 255) continue;
      const reflection = shine / alpha;
      rim.data[i] = 40 + 215 * reflection;
      rim.data[i + 1] = 81 + 174 * reflection;
      rim.data[i + 2] = 126 + 129 * reflection;
      rim.data[i + 3] = 255 * alpha;
    }
  }
  context.putImageData(pixels, 0, 0);
  const url = canvas.toDataURL();
  context.putImageData(rim, 0, 0);
  return { url, rim: canvas.toDataURL(), scale: strength * 2 };
}

// Some touch WebKit ports accept the blur declaration but composite
// unfiltered glyphs through the glass. In those ports let only the sky
// show through the two rounded controls. Native iOS uses its own blur.
function protectGlassInk(mast: Element) {
  const controls = Array.from(mast.querySelectorAll(".glass-nav,.theme-switch"));
  let article: HTMLElement | null;
  let outline = "";
  let apertures: { x: number; y: number; curve: string }[] = [];
  function align() {
    if (!article) return;
    const y = window.scrollY;
    article.style.clipPath = y <= 0 ? "" : `path(evenodd, "${outline}${apertures.map(
      box => `M${box.x} ${box.y + y}${box.curve}`,
    ).join("")}")`;
  }
  function measure() {
    if (!article) return;
    // All coordinates are relative to the article. Scrolling only translates
    // the cutouts and never needs a layout read or a new image.
    const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = article;
    outline = `M-32 -32H${offsetWidth + 32}V${offsetHeight + 32}H-32Z`;
    apertures = controls.map(control => {
      const { left, top, width, height } = control.getBoundingClientRect();
      const r = height / 2;
      const end = Math.max(0, width - height);
      return {
        x: left - offsetLeft + r, y: top - offsetTop,
        curve: `h${end}a${r} ${r} 0 0 1 0 ${height}h${-end}a${r} ${r} 0 0 1 0 ${-height}Z`,
      };
    });
    align();
  }
  const observer = new ResizeObserver(measure);
  function bind() {
    if (article) observer.unobserve(article);
    article = document.querySelector(".academic-module-content");
    // ResizeObserver supplies initial geometry before paint. A navigation
    // to the top should never force a layout during the article swap.
    if (article) observer.observe(article);
  }
  observer.observe(mast);
  for (const control of controls) observer.observe(control);
  window.addEventListener("scroll", align, { passive: true });
  document.addEventListener("astro:after-swap", bind);
  bind();
}

export function installGlass() {
  const mast = document.querySelector(".masthead--glass");
  if (!mast) return;
  // The article itself is the moving backdrop. Only toggle the optional
  // optical treatment when the first line reaches the sticky controls.
  const syncOverlap = () => mast.toggleAttribute("data-over-content", window.scrollY > 16);
  syncOverlap();
  window.addEventListener("scroll", syncOverlap, { passive: true });
  document.addEventListener("astro:after-swap", syncOverlap, { capture: true });

  if (window.ResizeObserver && matchMedia("(pointer: coarse)").matches &&
      CSS.supports("clip-path", 'path(evenodd, "M0 0H1V1Z")') &&
      (!CSS.supports("backdrop-filter", "blur(1px)") ||
        (CSS.supports("-webkit-backdrop-filter", "blur(1px)") && !CSS.supports("-webkit-touch-callout", "none"))))
    protectGlassInk(mast);

  if (
    !CSS.supports("backdrop-filter", "url(#lens)") ||
    !window.ResizeObserver ||
    matchMedia("(pointer: coarse), (prefers-reduced-transparency: reduce)").matches
  ) return;
  const defs = document.querySelector("#glass-lenses defs");
  if (!defs) return;
  // The bevel bends underlying type only when the header overlaps content.
  // Until then the fixed rim has the same silhouette without a filter pass.
  const controls = mast.querySelectorAll<HTMLElement>(".glass-nav,.theme-switch");
  controls.forEach((control, index) => {
    const id = "glass-optics-" + index;
    const filter = element("filter", {
      id,
      x: "0%",
      y: "0%",
      width: "100%",
      height: "100%",
      "color-interpolation-filters": "sRGB",
    });
    const surface = element("feImage", {
      width: "100%",
      height: "100%",
      preserveAspectRatio: "none",
      result: "surface",
    });
    const displacement = element("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "surface",
      xChannelSelector: "R",
      yChannelSelector: "G",
    });
    filter.append(surface, displacement);
    let previousSize = "";
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize?.[0];
      const width = Math.round(box?.inlineSize ?? control.offsetWidth);
      const height = Math.round(box?.blockSize ?? control.offsetHeight);
      const size = width + "x" + height;
      if (width < 2 || height < 2 || size === previousSize) return;
      const map = lensMap(width, height);
      if (!map) return;
      control.style.setProperty("--lens-rim", "url(" + map.rim + ")");
      surface.setAttribute("href", map.url);
      displacement.setAttribute("scale", String(map.scale));
      if (!previousSize) {
        defs.append(filter);
        control.style.setProperty("--scroll-lens", "url(#" + id + ")");
      }
      previousSize = size;
    });
    observer.observe(control, { box: "border-box" });
  });
}
