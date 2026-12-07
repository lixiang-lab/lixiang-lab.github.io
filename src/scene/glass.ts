const svgNS = "http://www.w3.org/2000/svg";

function element(tag: string, attributes: Record<string, string>) {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
}

// The two displacement channels encode the bent background ray for a rounded glass edge.
function lensMap(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const pixels = context.createImageData(width, height);
  const radius = Math.min(width, height) / 2;
  const bevel = Math.min(6, radius * 0.28);
  const strength = Math.min(5, radius * 0.27);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - width / 2;
      const dy = y + 0.5 - height / 2;
      const nx =
        dx - Math.max(radius - width / 2, Math.min(width / 2 - radius, dx));
      const ny =
        dy - Math.max(radius - height / 2, Math.min(height / 2 - radius, dy));
      const length = Math.hypot(nx, ny);
      const edge = radius - length;
      const slope = edge >= 0 && edge < bevel ? (1 - edge / bevel) ** 2 : 0;
      const theta = Math.asin(0.97 * slope);
      const shift =
        Math.tan(theta - Math.asin(Math.sin(theta) / 1.47)) /
        Math.max(1, length);
      const i = 4 * (y * width + x);
      pixels.data[i] = 128 - 126 * nx * shift;
      pixels.data[i + 1] = 128 - 126 * ny * shift;
      pixels.data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return { url: canvas.toDataURL(), scale: strength * 2 };
}

export function installGlass() {
  if (!CSS.supports("backdrop-filter", "url(#lens)") || !window.ResizeObserver)
    return;
  let serial = 0;
  const defs = document.querySelector("#glass-lenses defs");
  if (!defs) return;
  const cache = new Map<string, string>();
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const target = entry.target as HTMLElement;
      if (!target.isConnected) continue;
      const width = target.offsetWidth,
        height = target.offsetHeight;
      if (width < 2 || height < 2) continue;
      const key = width + "x" + height;
      let id = cache.get(key);
      if (!id) {
        const map = lensMap(width, height);
        if (!map) continue;
        id = "glass-optics-" + ++serial;
        const filter = element("filter", {
          id,
          x: "0%",
          y: "0%",
          width: "100%",
          height: "100%",
          "color-interpolation-filters": "sRGB",
        });
        filter.append(
          element("feImage", {
            href: map.url,
            width: "100%",
            height: "100%",
            preserveAspectRatio: "none",
            result: "surface",
          }),
        );
        filter.append(
          element("feDisplacementMap", {
            in: "SourceGraphic",
            in2: "surface",
            xChannelSelector: "R",
            yChannelSelector: "G",
            scale: String(map.scale),
          }),
        );
        defs.append(filter);
        cache.set(key, id);
      }
      target.style.setProperty("--lens", "url(#" + id + ")");
    }
  });
  document
    .querySelectorAll(".glass-nav,.theme-switch")
    .forEach((control) => observer.observe(control));
  let contacts: Element[] = [];
  function bindContacts() {
    contacts.forEach((control) => observer.unobserve(control));
    contacts = Array.from(document.querySelectorAll(".about-contact .glass-control"));
    contacts.forEach((control) => observer.observe(control));
  }
  bindContacts();
  document.addEventListener("astro:after-swap", bindContacts);
}
