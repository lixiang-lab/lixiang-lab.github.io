// Sunlight, aurora and suspended particles share one viewport projection.
const projection = `
uniform vec2 size;
uniform float opticsTime, paperHeight, scenicMargin, nightMix;
uniform vec4 pageLights;

float curve(float x) {
  return exp(-x * x);
}

float lightStrength(float side) {
  float exposure = dot(pageLights, vec4(1.0, 0.96, 0.98, 1.02));
  return exposure * mix(1.0, 0.68, side);
}

float glassAxis(float y, float side) {
  float parallax = dot(pageLights, vec4(0.0, 0.025, -0.019, 0.014));
  float tilt = mix(-0.52, 0.36, side);
  float drift = 0.043 * sin(opticsTime * 0.48 + side * 2.0 + y * 3.1);
  drift += (1.0 - nightMix) * (0.068 * sin(opticsTime * 0.23 + side + 2.4 * y)
    + 0.024 * sin(opticsTime * 0.37 - 5.8 * y));
  return 0.57 + parallax + tilt * y + 0.22 * y * y + drift;
}

float glassCenter(float side) {
  return 0.46 + 0.10 * side;
}

float glassVisibility(float width) {
  return smoothstep(65.0, 145.0, width);
}

float glassSpan(float width) {
  return min(width, 660.0);
}

float glassInset(float width) {
  return max(0.0, (width - glassSpan(width)) * 0.43);
}
`;

export const opticalField = `
varying vec2 uvScreen;
${projection}

float scatteredLight(vec2 p, float edge, float side) {
  float transmit = 1.0;
  float light = 0.0;
  // Integrate across the illuminated air. The front layers occlude the back
  // layers and the light broadens with distance from the narrow glass edge.
  for (int i = 0; i < 5; ++i) {
    float z = (float(i) + 0.5) / 5.0;
    vec2 samplePoint = p + vec2(0.27, -0.17) * (z - 0.5);
    float axis = edge - 0.083 + z * 0.17
      + (samplePoint.y + 0.14) * (0.19 + z * 0.19);
    float spread = 0.13 + z * 0.24;
    float density = curve((samplePoint.x - axis) / spread)
      * curve((samplePoint.y + 0.16 * z) / (0.27 + z * 0.12));
    float extinction = 1.0 - exp(-density * 0.27);
    float shimmer = 0.85 + 0.15 * sin(opticsTime * 0.45 - 3.9 * z + side * 1.7);
    light += transmit * extinction * mix(0.56, 1.0, z) * shimmer;
    transmit *= 1.0 - extinction;
  }
  return light;
}

float auroraCurtain(float x, float y, float edge, float side) {
  // Fine streaks run down from the shared optical arc. Phase travels along
  // them, while unequal spacing gives the curtain a folded cross section.
  float time = opticsTime * 0.62 + side * 1.8;
  float curl = sin(5.2 * y - time) * 0.082
    + sin(10.3 * y + time * 0.67) * 0.040;
  float distance = x - edge - curl;
  float spacing = sin(18.0 * distance + y * 2.9 + time * 0.50)
    + 0.37 * sin(31.0 * distance - 6.0 * y + time);
  float folds = 0.50 + 0.50 * sin(38.0 * distance + 1.65 * spacing + time);
  float thread = 0.82 + 0.18 * sin(104.0 * distance + 3.5 * spacing - time * 0.78);
  float rays = (0.34 + 0.66 * folds * folds) * thread;
  return rays * curve(distance / 0.26) * curve((y + 0.06 + 0.029 * spacing) / 0.43);
}

// Integrate light through a moving, rippled pane. Different depths see
// slightly different facets, widening the penumbra away from the window.
vec2 windowLight(vec2 uv) {
  float t = opticsTime * 0.24;
  float h = 1.0 - uv.y;
  float aspect = clamp(size.x / size.y, 0.76, 2.2);
  float x = uv.x * aspect - h * 0.48;
  float aperture = 0.0;
  float caustic = 0.0;
  float drift = 0.062 * sin(t) + 0.025 * sin(1.73 * t + h * 2.8);
  for (int i = 0; i < 5; i++) {
    float z = (float(i) + 0.5) * 0.2;
    float u = x + (z - 0.5) * (0.075 + h * 0.19) + drift;
    float phase = 12.0 * u + 1.4 * z + 0.6 * sin(t * 1.3 + z);
    float fold = u + 0.039 * sin(phase) + 0.011 * sin(2.8 * phase - t);
    float width = 0.042 + 0.055 * h;
    aperture += curve((fold - 0.075) / (width * 1.7))
      + 0.64 * curve((fold - 0.34) / width);
    caustic += curve((fold - 0.23) / (0.015 + 0.03 * h));
  }
  float falloff = exp(-1.9 * h) * curve((x - 0.18) / 0.51);
  float light = aperture * 0.2;
  return vec2(0.58 - 0.43 * light, 0.42 * light + 0.15 * caustic) * falloff;
}

void main() {
  vec2 pixels = vec2(uvScreen.x, 1.0 - uvScreen.y) * size;
  float side = step(size.x * 0.5, pixels.x);
  float fromEdge = min(pixels.x, size.x - pixels.x);
  float shoulder = glassVisibility(scenicMargin);
  const vec2 neutral = vec2(128.0 / 255.0);
  vec4 compact = vec4(0.0);
  if (nightMix < 1.0) compact.ba = windowLight(uvScreen) * (1.0 - nightMix);

  if (shoulder < 0.999) {
    // Project a portion of the same optical surface into the upper corner
    // when the desktop glass no longer fits beside the text.
    float x = min(uvScreen.x, 1.0 - uvScreen.x);
    float y = 1.0 - uvScreen.y - 0.18 - 0.08 * side;
    float line = 0.070 + 0.21 * y + 0.42 * y * y
      + 0.017 * sin(opticsTime * 0.64 + side * 2.2 + y * 5.1);
    float distance = x - line;
    float veil = (1.0 - shoulder) * curve(y / 0.22) * lightStrength(side);
    float rim = curve(distance / 0.015) * veil * (0.24 + 0.17 * sin(opticsTime * 0.71 + y * 9.2))
      + nightMix * veil * auroraCurtain(x * 3.0, y * 1.4, line * 3.0, side) * 0.27;
    float scatter = curve((distance + 0.025) / 0.099) * veil * 0.28;
    vec2 shift = vec2(2.0 * side - 1.0, 0.34) * 0.041 * tanh(distance * 35.0)
      * curve(distance / 0.052) * veil;
    compact += vec4(shift, scatter, rim);
  }
  float span = max(1.0, glassSpan(scenicMargin));
  float x = (scenicMargin - fromEdge - glassInset(scenicMargin)) / span;
  float y = pixels.y / paperHeight - glassCenter(side);
  float envelope = smoothstep(0.0, 0.17, x) * (1.0 - smoothstep(0.91, 1.09, x))
    * (1.0 - smoothstep(0.33, 0.66, abs(y))) * shoulder * lightStrength(side);
  if (envelope <= 0.001) {
    gl_FragColor = vec4(neutral, 0.0, 0.0) + compact;
    return;
  }

  float edge = glassAxis(y, side);
  float spread = 0.16 + 0.046 * sin(4.1 * y + side)
    + (1.0 - nightMix) * (0.075 + 0.035 * sin(opticsTime * 0.31 - 3.0 * y));
  float crossSection = (x - edge) / spread;
  float thickness = max(0.0, 1.0 - crossSection * crossSection);
  float interior = sqrt(thickness);
  float direction = 2.0 * side - 1.0;
  vec3 normal = normalize(vec3(direction * crossSection * 1.2,
    0.30 * crossSection - 0.27 * sin(y * 4.4), max(0.23, interior)));
  vec2 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.46).xy;
  vec2 shift = ray * envelope * smoothstep(0.0, 0.36, thickness) * 0.40;

  float sweep = opticsTime * 0.59 + 7.3 * y + side * 1.4;
  float fresnel = curve((crossSection + 0.96) / 0.11);
  float bevel = curve((crossSection - 0.81) / 0.073);
  float echo = curve((crossSection - 1.31) / 0.081) * 0.19;
  float rim = fresnel * (0.25 + 0.75 * curve(sin(sweep) / 0.56))
    + bevel * (0.12 + 0.57 * curve(sin(sweep - 1.3) / 0.58)) + echo;
  float haze = scatteredLight(vec2(x, y), edge, side);
  if (nightMix < 1.0) {
    // The two faces of the lens throw offset highlights. Vary their
    // separation with the local curvature rather than pulsing the whole arc.
    float t = opticsTime * 0.34 + side * 2.3;
    float fold = crossSection + 0.28 * sin(6.1 * y + t)
      + 0.13 * sin(11.0 * y - t * 0.63);
    float filament = curve((fold + 0.69) / 0.14);
    float reflection = curve((fold - 0.54 - 0.16 * sin(8.0 * y + t)) / 0.32);
    float focus = curve((fold + 0.48) / 0.47);
    float shade = curve((fold + 0.08) / 0.9) + 0.38 * curve((fold - 1.19) / 0.47);
    haze = mix(0.55 * haze + 0.43 * shade, haze, nightMix);
    rim = mix((0.44 * filament + 0.28 * reflection + 0.26 * focus)
      * (0.76 + 0.24 * sin(sweep)), rim, nightMix);
  }
  if (nightMix > 0.0) {
    float curtain = auroraCurtain(x, y, edge, side);
    rim = mix(rim, 0.30 * rim + 0.76 * curtain, nightMix);
    haze = mix(haze, 0.71 * haze + 0.24 * curtain, nightMix);
  }
  gl_FragColor = vec4(neutral + shift, envelope * haze, envelope * rim) + compact;
}`;

export const moteVertex = `
attribute vec2 variation;
uniform float pointScale;
${projection}
varying float clarity, brightness;

void main() {
  float side = step(0.0, position.x);
  float openness = glassVisibility(scenicMargin);
  float depth = position.z;
  float seed = variation.x;
  float time = opticsTime * (0.12 + 0.16 * depth);
  float life = fract(position.y / 2.3 + 0.5 + time * 0.31);
  float y = 0.56 - 1.12 * life;
  float x = glassAxis(y, side) + (seed - 0.5) * 0.73
    + 0.080 * sin(time * 4.0 + seed * 19.0);
  float distance = scenicMargin - x * glassSpan(scenicMargin) - glassInset(scenicMargin);
  float px = mix(distance, size.x - distance, side);
  float py = (y + glassCenter(side)) * paperHeight;
  gl_Position = vec4(2.0 * (vec2(px, size.y - py) / size) - 1.0, 0.0, 1.0);

  float focusDistance = abs(depth - 0.48);
  clarity = 1.0 - smoothstep(0.06, 0.45, focusDistance);
  brightness = openness * lightStrength(side)
    * smoothstep(0.02, 0.20, life) * (1.0 - smoothstep(0.78, 0.98, life))
    * smoothstep(0.12, 0.37, x) * (1.0 - smoothstep(0.78, 1.0, x))
    * (0.45 + 0.55 * sin(time * 2.4 + seed * 16.0) * sin(time * 2.4 + seed * 16.0))
    * mix(0.56, 1.0, clarity);
  gl_PointSize = max(1.9, pointScale * (4.3 + 9.0 * focusDistance + 1.4 * variation.y));
}
`;

export const moteFragment = `
varying float clarity, brightness;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float distance = dot(p, p);
  float core = exp(-distance * mix(4.5, 14.0, clarity));
  float halo = exp(-distance * 3.6) * (0.27 - 0.15 * clarity);
  float alpha = (core + halo) * (1.0 - smoothstep(0.68, 1.0, distance)) * brightness;
  gl_FragColor = vec4(1.0, clarity * core, 0.0, alpha);
}
`;
