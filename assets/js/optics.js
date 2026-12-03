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
uniform float uPublicationHalfWidth;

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
  float radius = 1.12 + abs(depth - 0.44) * 10.5;
  float blur = exp(-dot(offset, offset) / (radius * radius));
  float defocus = mix(1.0, 0.29, smoothstep(0.08, 0.48, abs(depth - 0.44)));
  return blur * defocus * smoothstep(0.48, 0.93, intensity);
}

vec3 environment(vec2 pixels) {
  vec2 cursor = uPointer - vec2(0.72, 0.20);
  vec2 point = pixels / uViewport.x;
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
  vec3 color = paper - area * shade * vec3(0.069, 0.093, 0.130);
  color += area * volume * vec3(0.139, 0.125, 0.103);
  color += area * caustic * vec3(0.052, 0.041, 0.026);

  float focusedDust = dust(pixels, 0.44, cursor);
  float softDust = dust(pixels, 0.14, cursor) + dust(pixels, 0.89, cursor);
  color = mix(color, vec3(0.68, 0.52, 0.32), focusedDust * area * 0.17);
  color += vec3(0.18, 0.145, 0.095) * area * (softDust * 0.42 + focusedDust * 0.10);
  return min(color, 1.0);
}

// The folds live in the space outside the publication list and taper into the paper.
vec3 publicationMargins(vec2 pixels, vec3 color) {
  float gutterWidth = uViewport.x * 0.5 - uPublicationHalfWidth;
  float offset = pixels.x - uViewport.x * 0.5;
  if (uPublicationHalfWidth <= 0.0 || gutterWidth <= 140.0 || abs(offset) <= uPublicationHalfWidth) return color;

  float across = (abs(offset) - uPublicationHalfWidth) / gutterWidth;
  float side = step(0.0, offset);
  float height = pixels.y / uBox.w;
  float vertical = height - mix(0.46, 0.37, side);
  float fade = smoothstep(0.13, 0.38, across) * (1.0 - smoothstep(0.83, 1.0, across));
  fade *= smoothstep(140.0, 330.0, gutterWidth) * smoothstep(0.09, 1.18, uTime);
  fade *= smoothstep(0.05, 0.22, height) * bell(vertical / 0.30);

  vec2 cursor = uPointer - vec2(0.72, 0.20);
  vec2 nearPointer = (pixels - uPointer * uViewport) / vec2(230.0, 185.0);
  float spotlight = exp(-dot(nearPointer, nearPointer));
  float fold = 0.58 + 0.22 * sin(vertical * 4.7 + mix(0.2, 2.65, side));
  fold += 0.055 * sin(vertical * 10.5 - uTime * 0.56 + side) + cursor.x * 0.12;
  fold += spotlight * cursor.y * 0.13;
  float distanceToFold = across - fold;

  float strokeWidth = max(0.006, 4.0 / gutterWidth);
  float threads = bell(distanceToFold / strokeWidth);
  threads += 0.56 * bell((distanceToFold + 0.057 + 0.023 * height) / (strokeWidth * 0.82));
  threads += 0.43 * bell((distanceToFold - 0.081) / (strokeWidth * 0.7)) * bell(vertical / 0.22);

  vec3 ink = mix(vec3(0.37, 0.48, 0.59), vec3(0.57, 0.45, 0.31), side);
  vec3 reflection = mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.97, 0.86), side);
  float shadow = 0.14 * bell((distanceToFold - 0.04) / 0.15) + threads * (0.19 + spotlight * 0.12);
  color = mix(color, ink, fade * shadow);
  float light = bell((distanceToFold + 0.035) / 0.032) * (0.36 + spotlight * 0.35);
  float flecks = dust(pixels, 0.51, cursor) * bell(distanceToFold / 0.19);
  return mix(color, reflection, fade * (light + 0.48 * flecks));
}

void main() {
  vec2 screen = vLocal * uBox.zw + uBox.xy;
  float disappearance = (1.0 - smoothstep(0.67, 1.0, vLocal.y))
    * (1.0 - smoothstep(75.0, 740.0, uScroll));
  gl_FragColor = vec4(publicationMargins(screen, environment(screen)), disappearance * 0.95);
}
`;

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
  const publicationWidthUniform = gl.getUniformLocation(program, "uPublicationHalfWidth");
  const publicationList = document.querySelector(".academic-page--publications .pub-list");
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
    canvas.width = Math.max(1, Math.round(box.width * scale));
    canvas.height = Math.max(1, Math.round(box.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform4f(boxUniform, box.left, box.top, box.width, box.height);
    gl.uniform1f(publicationWidthUniform, publicationList ? publicationList.getBoundingClientRect().width * 0.5 : 0);
  }

  return {
    canvas,
    resize,
    draw(time, pointer, viewport, scrollY) {
      if (lost || !box?.width || !box.height) return;
      gl.uniform1f(timeUniform, time);
      gl.uniform1f(scrollUniform, scrollY);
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
  const start = performance.now();
  const settleTime = 3.55;
  let lastPaint = -Infinity;
  let frame = 0;

  function scheduleOptics() {
    if (!frame && !document.hidden) frame = window.requestAnimationFrame(drawOptics);
  }

  function drawOptics(now) {
    frame = 0;
    if (document.hidden) return;
    if (now - lastPaint < 31 && !still.matches) {
      scheduleOptics();
      return;
    }
    const easing = still.matches ? 1 : 0.17;
    pointer.x += (target.x - pointer.x) * easing;
    pointer.y += (target.y - pointer.y) * easing;
    const time = still.matches ? settleTime : Math.min((now - start) / 1000, settleTime);
    lastPaint = now;
    for (const pass of opticsPasses) pass.draw(time, pointer, viewport, window.scrollY);
    const pointerMoving = Math.abs(pointer.x - target.x) + Math.abs(pointer.y - target.y) > 0.001;
    if (!still.matches && (time < settleTime || pointerMoving)) scheduleOptics();
  }

  function resizeOptics() {
    viewport.width = Math.max(1, document.documentElement.clientWidth);
    viewport.height = Math.max(1, window.innerHeight);
    for (const pass of opticsPasses) pass.resize();
    scheduleOptics();
  }

  const resizeObserver = new ResizeObserver(resizeOptics);
  for (const pass of opticsPasses) resizeObserver.observe(pass.canvas);
  window.addEventListener("resize", resizeOptics, { passive: true });
  window.addEventListener("scroll", scheduleOptics, { passive: true });
  document.addEventListener("visibilitychange", scheduleOptics);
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
