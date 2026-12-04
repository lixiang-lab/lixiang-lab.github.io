const opticsVertex = `
attribute vec2 aPosition;
varying vec2 vLocal;

void main() {
  vLocal = vec2(aPosition.x + 1.0, 1.0 - aPosition.y) * 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const opticsFragment = `
precision highp float;

varying vec2 vLocal;
uniform vec4 uBox;
uniform vec2 uViewport;
uniform vec2 uPointer;
uniform float uTime;
uniform float uScroll;
uniform int uScene;
uniform bool uNight;
uniform vec2 uReadingEdges;
uniform vec4 uNavigation;

const vec3 paper = vec3(246.0, 245.0, 241.0) / 255.0;

float bell(float value) {
  return exp(-value * value);
}

float grain(vec2 point) {
  vec2 cell = fract(point * vec2(0.1031, 0.1099));
  cell += dot(cell, cell.yx + 19.19);
  return fract(cell.x * cell.y);
}

// Integrate the illuminated density along a shallow volume in front of the paper.
float scatteredLight(vec2 point, float sweep) {
  float transmittance = 1.0;
  float scatter = 0.0;
  for (int slice = 0; slice < 7; slice++) {
    float depth = (float(slice) + 0.5) / 7.0;
    vec2 samplePoint = point + vec2(-0.18, 0.086) * depth;
    float across = samplePoint.x + 0.67 * samplePoint.y - sweep;
    float ribbon = bell(across / (0.045 + depth * 0.118));
    ribbon += 0.34 * bell((across - 0.104) / (0.024 + depth * 0.066));
    float density = 0.60 + 0.24 * sin(samplePoint.y * 14.0 + depth * 5.1)
      * cos(samplePoint.x * 12.0 - depth * 3.5);
    float absorbed = 1.0 - exp(-density * 0.19);
    scatter += transmittance * absorbed * ribbon;
    transmittance *= 1.0 - absorbed;
  }
  return scatter;
}

// The circle of confusion widens for dust farther away from the focal plane.
float dust(vec2 point, float depth, vec2 pointer) {
  float grid = mix(54.0, 116.0, depth);
  vec2 coords = (point + pointer * mix(5.0, 24.0, depth)
    + vec2(-4.0, 5.5) * uTime * mix(0.65, 1.7, depth)) / grid;
  vec2 tile = floor(coords) + depth * 51.0;
  float intensity = grain(tile);
  vec2 seed = vec2(grain(tile + 51.1), grain(tile + 73.5));
  vec2 offset = (fract(coords) - (0.22 + 0.56 * seed)) * grid;
  float radius = 2.25 + abs(depth - 0.44) * 14.5;
  float blur = exp(-dot(offset, offset) / (radius * radius));
  float defocus = mix(1.0, 0.29, smoothstep(0.08, 0.48, abs(depth - 0.44)));
  return blur * defocus * smoothstep(0.48, 0.93, intensity);
}

vec3 environment(vec2 pixels) {
  vec2 cursor = uPointer - vec2(0.72, 0.20);
  vec2 point = pixels / uViewport.x;
  if (uScene == 1) point.x = 1.0 - point.x;
  float sweep = 0.83 + cursor.x * 0.085 + cursor.y * 0.034
    + 0.073 * exp(-uTime * 0.91) + sin(uTime * 0.71) * 0.009;
  float area = smoothstep(0.37, 0.86, point.x)
    * (1.0 - smoothstep(0.12, 0.86, pixels.y / uViewport.y));
  if (area < 0.002) return paper;

  float diagonal = point.x + point.y * 0.65;
  float shade = bell((diagonal - sweep - 0.108) / 0.20);
  float volume = scatteredLight(point, sweep);
  float caustic = bell((diagonal - sweep + 0.047) / 0.018)
    + 0.36 * bell((diagonal - sweep - 0.066) / 0.024);
  vec3 color = paper - area * shade * vec3(0.058, 0.078, 0.105);

  float focusedDust = dust(pixels, 0.44, cursor);
  float softDust = dust(pixels, 0.14, cursor) + dust(pixels, 0.89, cursor);
  color = mix(color, vec3(0.68, 0.56, 0.38), focusedDust * area * 0.13);
  float radiance = area * (volume * 1.54 + caustic * 0.35 + softDust * 0.61);
  return mix(color, vec3(1.0, 0.98, 0.929), 1.0 - exp(-radiance));
}

// Bend the background through the existing glass pill without painting a second rim.
vec2 throughNavigation(vec2 pixels) {
  if (uNavigation.z <= 0.0) return pixels;

  float radius = uNavigation.w * 0.5;
  vec2 local = pixels - uNavigation.xy;
  vec2 axis = vec2(clamp(local.x, radius, uNavigation.z - radius), radius);
  vec2 radial = local - axis;
  float depth = length(radial) / radius;
  if (depth >= 1.0) return pixels;

  vec3 normal = normalize(vec3(radial / radius * 0.76, 1.0));
  vec2 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.46).xy;
  return pixels + ray * min(radius * 1.6, 34.0) * (1.0 - smoothstep(0.78, 1.0, depth));
}

vec3 ambientDepth(vec2 pixels, vec3 color) {
  vec2 point = pixels / vec2(uViewport.x, uBox.w);
  vec2 cursor = uPointer - vec2(0.72, 0.20);
  if (uScene == 0) {
    float veil = bell((point.x - 0.14 - cursor.x * 0.08) / 0.26) * bell((point.y - 0.32) / 0.30);
    float focused = dust(pixels, 0.44, cursor);
    float defocused = dust(pixels, 0.09, cursor) + dust(pixels, 0.86, cursor);
    color = mix(color, vec3(0.85, 0.78, 0.65), veil * 0.15);
    color = mix(color, vec3(0.53, 0.45, 0.33), veil * focused * 0.32);
    return mix(color, vec3(1.0, 0.98, 0.88), veil * defocused * 0.92);
  }

  if (uScene == 1) {
    float fog = bell((point.x - 0.12 - cursor.x * 0.05) / 0.30) * bell((point.y - 0.39) / 0.38);
    return mix(color, vec3(0.68, 0.78, 0.79), 0.21 * fog);
  }

  if (uScene == 3) {
    float light = bell((point.x - 0.84 - cursor.x * 0.07) / 0.29) * bell((point.y - 0.40) / 0.32);
    return mix(color, vec3(0.88, 0.82, 0.67), 0.21 * light);
  }

  return color;
}

struct Margin {
  float across;
  float side;
  float height;
  float width;
  float fade;
  float spotlight;
};

vec3 publicationFolds(vec2 pixels, vec3 color, Margin margin) {
  float vertical = margin.height - mix(0.46, 0.37, margin.side);
  float fade = margin.fade * bell(vertical / 0.30);

  vec2 cursor = uPointer - vec2(0.72, 0.20);
  float fold = 0.58 + 0.22 * sin(vertical * 4.7 + mix(0.2, 2.65, margin.side));
  fold += 0.055 * sin(vertical * 10.5 - uTime * 0.56 + margin.side) + cursor.x * 0.12;
  fold += margin.spotlight * cursor.y * 0.13;
  float distanceToFold = margin.across - fold;

  float foldSurface = bell(distanceToFold / 0.15);
  float slope = 2.1 * distanceToFold / 0.15 * foldSurface;
  vec3 normal = normalize(vec3(slope, -0.22 * slope, 1.0));
  vec2 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.46).xy;
  float edgeShift = ray.x * min(0.13, 44.0 / margin.width);

  vec3 ink = mix(vec3(0.37, 0.48, 0.59), vec3(0.57, 0.45, 0.31), margin.side);
  vec3 reflection = mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.97, 0.86), margin.side);
  float edge = distanceToFold + edgeShift;
  float shadow = 0.13 * bell((edge - 0.045) / 0.102) + 0.08 * foldSurface;
  color = mix(color, ink, fade * shadow);

  float core = bell((edge + 0.023) / 0.018);
  float spill = bell((edge + 0.068) / 0.065);
  float light = core * (0.42 + margin.spotlight * 0.22) + spill * 0.22;
  float flecks = dust(pixels, 0.51, cursor) * foldSurface;
  return mix(color, reflection, fade * (light + 0.26 * flecks));
}

vec3 aboutMotes(vec2 pixels, vec3 color, Margin margin) {
  vec2 cursor = uPointer - vec2(0.72, 0.20);
  float height = margin.height - mix(0.40, 0.55, margin.side);
  float trail = 0.53 + 0.18 * sin(5.8 * height + 1.6 * margin.side - uTime * 0.48);
  float fade = margin.fade * bell((margin.across - trail) / 0.24) * bell(height / 0.27);
  float near = dust(pixels, 0.82, cursor);
  float focus = dust(pixels, 0.46, cursor);
  float far = dust(pixels, 0.11, cursor);

  vec3 haze = mix(vec3(0.79, 0.82, 0.83), vec3(0.87, 0.76, 0.61), margin.side);
  color = mix(color, haze, fade * 0.24);
  float sunbeam = bell((margin.across - trail + height * 0.29) / 0.17);
  float glint = focus * sunbeam;
  color = mix(color, vec3(0.61, 0.50, 0.34), fade * focus * 0.40);
  return mix(color, vec3(1.0, 0.975, 0.87), fade * (0.70 * near + 0.22 * far + 0.41 * glint));
}

vec3 experienceWindowLight(vec3 color, Margin margin) {
  vec2 cursor = uPointer - vec2(0.72, 0.20);
  float height = margin.height - mix(0.40, 0.56, margin.side);
  float diagonal = margin.across - mix(0.55, 0.66, margin.side) + height * mix(0.87, -0.58, margin.side);
  diagonal += height * height * 0.21 - cursor.x * 0.09 + 0.021 * sin(uTime * 0.72);

  // The penumbra widens as light travels farther from the window.
  float softness = mix(0.09, 0.24, smoothstep(0.15, 0.77, margin.height));
  float shadow = bell((diagonal - 0.13) / (softness + 0.08));
  float lit = bell((diagonal + 0.05) / (softness * 0.84));
  float bounce = bell((diagonal + 0.28) / (softness + 0.20));
  float fade = margin.fade * bell(height / 0.34) * mix(1.0, 0.62, margin.side);
  color = mix(color, vec3(0.56, 0.67, 0.68), fade * shadow * 0.23);
  return mix(color, vec3(1.0, 0.986, 0.95), fade * (lit * (0.56 + 0.22 * margin.spotlight) + bounce * 0.18));
}

vec3 serviceCaustics(vec3 color, Margin margin) {
  vec2 cursor = uPointer - vec2(0.72, 0.20);
  float height = margin.height - mix(0.29, 0.51, margin.side);
  vec2 point = vec2(margin.across, height) * vec2(6.7, 6.3) - cursor * 0.64;
  float phase = uTime * 0.32 + margin.side * 1.2;
  vec2 primary = vec2(0.83, 0.53);
  vec2 secondary = vec2(-0.49, 0.91);
  float first = 1.44 * sin(dot(point, primary) + phase);
  float second = 1.09 * sin(dot(point, secondary) - phase * 0.73);

  // The derivative of the ray mapping is its change in area. Small areas concentrate light.
  vec2 diagonal = vec2(1.0) + first * primary * primary + second * secondary * secondary;
  float shear = first * primary.x * primary.y + second * secondary.x * secondary.y;
  float area = diagonal.x * diagonal.y - shear * shear;
  float crest = bell(area / 0.115);
  float scattered = bell(area / 0.35);
  float fade = margin.fade * bell((margin.across - 0.57) / 0.26) * bell(height / 0.29);
  fade *= mix(0.64, 1.0, margin.side);

  color = mix(color, vec3(0.67, 0.62, 0.49), fade * 0.17);
  vec3 warm = mix(vec3(1.0, 0.982, 0.87), vec3(1.0), margin.spotlight);
  return mix(color, warm, fade * (crest * (0.63 + 0.20 * margin.spotlight) + 0.15 * scattered));
}

vec3 pageMargins(vec2 pixels, vec3 color) {
  float side = step((uReadingEdges.x + uReadingEdges.y) * 0.5, pixels.x);
  float fromText = mix(uReadingEdges.x - pixels.x, pixels.x - uReadingEdges.y, side);
  float gutterWidth = mix(uReadingEdges.x, uViewport.x - uReadingEdges.y, side);
  if (fromText <= 0.0 || gutterWidth <= 65.0) return color;

  float across = fromText / gutterWidth;
  float height = (pixels.y + min(uScroll, 400.0) * 0.035) / uBox.w;
  float fade = smoothstep(0.12, 0.38, across) * (1.0 - smoothstep(0.83, 1.0, across));
  fade *= smoothstep(65.0, 300.0, gutterWidth) * smoothstep(0.08, 1.30, uTime);
  fade *= smoothstep(0.05, 0.22, height);

  vec2 pointerDistance = (pixels - uPointer * uViewport) / vec2(230.0, 185.0);
  Margin margin = Margin(across, side, height, gutterWidth, fade, exp(-dot(pointerDistance, pointerDistance)));
  if (uScene == 0) return aboutMotes(pixels, color, margin);
  if (uScene == 1) return experienceWindowLight(color, margin);
  if (uScene == 3) return serviceCaustics(color, margin);
  return publicationFolds(pixels, color, margin);
}

float nebulaNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 weight = fract(point);
  weight = weight * weight * (3.0 - 2.0 * weight);
  return mix(mix(grain(cell), grain(cell + vec2(1.0, 0.0)), weight.x),
    mix(grain(cell + vec2(0.0, 1.0)), grain(cell + vec2(1.0)), weight.x), weight.y);
}

// Slow parallax and a wider circle of confusion separate the distant stars from the foreground.
float nightStars(vec2 pixels, vec2 pointer, float depth) {
  float spacing = mix(34.0, 100.0, depth);
  vec2 coords = (pixels + pointer * mix(4.0, 20.0, depth)
    + vec2(-1.8, 0.93) * uTime * depth) / spacing;
  vec2 tile = floor(coords) + depth * 97.3;
  float seed = grain(tile + 23.7);
  if (seed < 0.42) return 0.0;

  vec2 jitter = vec2(grain(tile + 32.2), grain(tile + 61.1));
  vec2 delta = (fract(coords) - (0.13 + 0.74 * jitter)) * spacing;
  float size = mix(1.15, 1.75, depth) + 0.65 * smoothstep(0.7, 1.0, seed);
  float distance = length(delta);
  float core = bell(distance / size);
  float halo = bell(distance / (size * mix(1.35, 3.2, depth)));
  float flicker = 0.85 + 0.15 * sin(seed * 583.0 + uTime * 0.55);
  return (core + halo * depth * 0.15) * mix(0.33, 1.0, seed) * flicker;
}

vec3 nightSky(vec2 screen, vec2 pixels) {
  vec2 pointer = uPointer - vec2(0.72, 0.20);
  vec2 center = vec2(0.75, 0.37);
  vec3 cloud = vec3(0.19, 0.27, 0.52);
  vec3 haze = vec3(0.34, 0.21, 0.45);
  float slope = 0.53;
  if (uScene == 1) {
    center = vec2(0.22, 0.40);
    cloud = vec3(0.16, 0.32, 0.47);
    haze = vec3(0.27, 0.21, 0.46);
    slope = -0.72;
  } else if (uScene == 2) {
    center = vec2(0.86, 0.47);
    cloud = vec3(0.19, 0.29, 0.47);
    haze = vec3(0.31, 0.20, 0.40);
    slope = -0.42;
  } else if (uScene == 3) {
    center = vec2(0.81, 0.36);
    cloud = vec3(0.16, 0.34, 0.41);
    haze = vec3(0.22, 0.26, 0.45);
    slope = 0.79;
  }

  vec2 point = (pixels - uBox.zw * center) / uBox.w - pointer * 0.032;
  float tide = 0.027 * uTime;
  float grainCloud = nebulaNoise(point * 5.4 + vec2(tide, 7.8));
  float wisps = nebulaNoise(point * 13.1 + vec2(grainCloud * 3.4, tide));
  float across = point.y + point.x * slope + (grainCloud - 0.5) * 0.17;
  float extent = bell(point.x / 0.78);
  float veil = bell((across + 0.05) / 0.33) * extent;
  float lane = bell((across - 0.04 * (wisps - 0.5)) / 0.12) * extent;
  float laneShadow = 1.0 - 0.68 * bell((across + (wisps - 0.5) * 0.10 - 0.035) / 0.026);
  float fromInk = max(uReadingEdges.x - screen.x, screen.x - uReadingEdges.y);
  float margins = smoothstep(-90.0, 60.0, fromInk);
  float header = 1.0 - smoothstep(55.0, 170.0, screen.y);
  float clarity = mix(0.4, 1.0, max(margins, header * 0.78));

  vec3 color = vec3(8.0, 10.0, 17.0) / 255.0;
  color += veil * haze * (0.10 + grainCloud * 0.13);
  color += lane * laneShadow * cloud * (0.11 + 0.27 * wisps) * mix(0.65, 1.0, margins);
  float far = nightStars(pixels, pointer, 0.15);
  float near = nightStars(pixels + vec2(21.0, 9.0), pointer, 0.86);
  color += vec3(0.52, 0.63, 0.87) * far * clarity * (0.17 + lane * 0.18);
  color += vec3(0.70, 0.79, 1.0) * near * clarity * 0.56;
  return color;
}

void main() {
  vec2 screen = vLocal * uBox.zw + uBox.xy;
  vec2 transmitted = throughNavigation(screen);
  float fade = 1.0 - smoothstep(0.67, 1.0, vLocal.y);
  if (uNight) {
    float scrollFade = 1.0 - smoothstep(75.0, 900.0, uScroll) * 0.24;
    gl_FragColor = vec4(nightSky(screen, transmitted), fade * scrollFade * 0.97);
    return;
  }
  vec3 color = ambientDepth(transmitted, environment(transmitted));
  float disappearance = fade * (1.0 - smoothstep(75.0, 740.0, uScroll));
  gl_FragColor = vec4(pageMargins(screen, color), disappearance * 0.95);
}
`;

const academicScenes = { about: 0, experience: 1, publications: 2, service: 3 };
const readingArea = document.getElementById("main");
const navigation = document.querySelector(".glass-nav");

function compileOpticsShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createOpticsPass(canvas) {
  if (!readingArea || !navigation) return null;
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: "low-power"
  });
  if (!gl) return null;

  const vertex = compileOpticsShader(gl, gl.VERTEX_SHADER, opticsVertex);
  const fragment = compileOpticsShader(gl, gl.FRAGMENT_SHADER, opticsFragment);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(message);
  }
  gl.useProgram(program);

  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const boxUniform = gl.getUniformLocation(program, "uBox");
  const viewportUniform = gl.getUniformLocation(program, "uViewport");
  const pointerUniform = gl.getUniformLocation(program, "uPointer");
  const timeUniform = gl.getUniformLocation(program, "uTime");
  const scrollUniform = gl.getUniformLocation(program, "uScroll");
  const nightUniform = gl.getUniformLocation(program, "uNight");
  const readingEdgesUniform = gl.getUniformLocation(program, "uReadingEdges");
  const navigationUniform = gl.getUniformLocation(program, "uNavigation");
  gl.uniform1i(gl.getUniformLocation(program, "uScene"), academicScenes[document.documentElement.dataset.academicScene] ?? 0);
  const pixelBudget = 235000;

  let box;
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
    canvas.removeAttribute("data-optics-ready");
  });

  function resize() {
    box = canvas.getBoundingClientRect();
    if (lost || !box.width || !box.height) return;
    const scale = Math.min(window.devicePixelRatio || 1, Math.sqrt(pixelBudget / (box.width * box.height)));
    const width = Math.max(1, Math.round(box.width * scale));
    const height = Math.max(1, Math.round(box.height * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform4f(boxUniform, box.left, box.top, box.width, box.height);

    const textBounds = readingArea.getBoundingClientRect();
    const textStyle = getComputedStyle(readingArea);
    gl.uniform2f(readingEdgesUniform, textBounds.left + parseFloat(textStyle.paddingLeft),
      textBounds.right - parseFloat(textStyle.paddingRight));

    const pill = navigation.getBoundingClientRect();
    gl.uniform4f(navigationUniform, pill.left, pill.top, pill.width, pill.height);
  }

  return {
    canvas,
    resize,
    draw(time, pointer, viewport, scrollY, night) {
      if (lost || !box?.width || !box.height) return;
      gl.uniform1f(timeUniform, time);
      gl.uniform1f(scrollUniform, scrollY);
      gl.uniform1i(nightUniform, night ? 1 : 0);
      gl.uniform2f(pointerUniform, pointer.x, pointer.y);
      gl.uniform2f(viewportUniform, viewport.width, viewport.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!canvas.hasAttribute("data-optics-ready")) canvas.setAttribute("data-optics-ready", "");
    }
  };
}

const opticsPasses = [];
for (const canvas of document.querySelectorAll("[data-optics-pass]")) {
  try {
    const pass = createOpticsPass(canvas);
    if (pass) opticsPasses.push(pass);
  } catch (error) {
    console.warn("The page is using its standard glass and lighting styles.", error);
  }
}

if (opticsPasses.length) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const viewport = { width: 1, height: 1 };
  const target = { x: 0.72, y: 0.20 };
  const pointer = { ...target };
  let start = performance.now();
  let night = document.documentElement.dataset.academicTheme === "night";
  const settleTime = 3.8;
  let lastPaint = -Infinity;
  let frame = 0;

  function scheduleOptics() {
    if (!frame && !document.hidden) frame = window.requestAnimationFrame(drawOptics);
  }

  function drawOptics(now) {
    frame = 0;
    if (document.hidden) return;
    const elapsed = now - lastPaint;
    const step = elapsed > 80 ? 1 / 60 : elapsed / 1000;
    const easing = still.matches ? 1 : 1 - Math.exp(-9.5 * step);
    pointer.x += (target.x - pointer.x) * easing;
    pointer.y += (target.y - pointer.y) * easing;
    const intro = Math.min((now - start) / (1000 * settleTime), 1);
    const time = settleTime * (still.matches ? 1 : intro * (2 - intro));
    lastPaint = now;
    for (const pass of opticsPasses) pass.draw(time, pointer, viewport, window.scrollY, night);
    const pointerMoving = Math.abs(pointer.x - target.x) + Math.abs(pointer.y - target.y) > 0.001;
    if (!still.matches && (intro < 1 || pointerMoving)) scheduleOptics();
  }

  function resizeOptics() {
    viewport.width = Math.max(1, document.documentElement.clientWidth);
    viewport.height = Math.max(1, window.innerHeight);
    for (const pass of opticsPasses) pass.resize();
    scheduleOptics();
  }

  const resizeObserver = new ResizeObserver(resizeOptics);
  for (const pass of opticsPasses) resizeObserver.observe(pass.canvas);
  resizeObserver.observe(readingArea);
  resizeObserver.observe(navigation);
  window.addEventListener("resize", resizeOptics, { passive: true });
  window.addEventListener("scroll", scheduleOptics, { passive: true });
  document.addEventListener("visibilitychange", scheduleOptics);
  document.addEventListener("academic-theme-change", () => {
    night = document.documentElement.dataset.academicTheme === "night";
    start = performance.now();
    if (frame) window.cancelAnimationFrame(frame);
    drawOptics(start);
  });
  function resetOpticsPointer() {
    target.x = 0.72;
    target.y = 0.20;
    scheduleOptics();
  }

  still.addEventListener("change", resetOpticsPointer);
  document.documentElement.addEventListener("pointerleave", resetOpticsPointer);
  window.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || still.matches) return;
    target.x = event.clientX / viewport.width;
    target.y = event.clientY / viewport.height;
    scheduleOptics();
  }, { passive: true });
  resizeOptics();
}
