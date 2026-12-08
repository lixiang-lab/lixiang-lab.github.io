// Original authored optical studies, composited in display space over the daylight scene.
export const marginLight = `
float bell(float value) {
  return exp(-value * value);
}

float grain(vec2 point) {
  vec2 cell = fract(point * vec2(0.1031, 0.1099));
  cell += dot(cell, cell.yx + 19.19);
  return fract(cell.x * cell.y);
}


// The circle of confusion widens for dust farther away from the focal plane.
float dust(vec2 point, float depth) {
  float grid = mix(54.0, 116.0, depth);
  vec2 coords = (point + vec2(-4.0, 5.5) * opticsTime * mix(0.65, 1.7, depth)) / grid;
  vec2 tile = floor(coords) + depth * 51.0;
  float intensity = grain(tile);
  vec2 seed = vec2(grain(tile + 51.1), grain(tile + 73.5));
  vec2 offset = (fract(coords) - (0.22 + 0.56 * seed)) * grid;
  float radius = 2.25 + abs(depth - 0.44) * 14.5;
  float blur = exp(-dot(offset, offset) / (radius * radius));
  float defocus = mix(1.0, 0.29, smoothstep(0.08, 0.48, abs(depth - 0.44)));
  return blur * defocus * smoothstep(0.48, 0.93, intensity);
}


struct Margin {
  float across;
  float side;
  float height;
  float width;
  float fade;
  float sunlight;
};

vec3 daylightScattering(vec3 color, Margin margin) {
  // Light attenuates through a shallow volume. The illuminated part has no
  // hard edges and the matte paper still shows through the scattered light.
  float transmittance = 1.0;
  float scattered = 0.0;
  float drift = 0.06 * sin(opticsTime * 0.21 + margin.side * 1.8);
  for (int i = 0; i < 4; i++) {
    float depth = (float(i) + 0.5) * 0.25;
    float x = mix(margin.across, 0.88, depth * 0.53);
    float y = margin.height + depth * 0.08;
    float center = mix(0.25, 0.58, margin.side) + drift + 0.09 * sin(4.1*x + depth*2.5);
    float density = bell((y - center) / (0.32 + 0.12 * depth)) * bell((x - 0.49) / 0.44);
    float extinction = 1.0 - exp(-0.23*density);
    scattered += transmittance * extinction * (0.55 + 0.45 * depth);
    transmittance *= 1.0 - extinction;
  }
  vec3 cool = vec3(0.87, 0.90, 0.93);
  vec3 warm = vec3(1.0, 0.980, 0.941);
  color = mix(color, cool, margin.fade * (1.0 - transmittance) * 0.22);
  return mix(color, warm, margin.fade * scattered * 0.81);
}

vec3 publicationFolds(vec2 pixels, vec3 color, Margin margin) {
  float vertical = margin.height - mix(0.46, 0.37, margin.side);
  float fade = margin.fade * bell(vertical / 0.30);

  float fold = 0.64 + 0.16 * sin(vertical * 4.1 + mix(0.2, 2.65, margin.side));
  fold += 0.074 * sin(vertical * 8.8 - opticsTime * 0.28 + margin.side);
  float distanceToFold = margin.across - fold;

  float foldSurface = bell(distanceToFold / 0.15);
  float slope = 2.1 * distanceToFold / 0.15 * foldSurface;
  vec3 normal = normalize(vec3(slope, -0.22 * slope, 1.0));
  vec2 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.46).xy;
  float edgeShift = ray.x * min(0.13, 44.0 / margin.width);

  vec3 ink = mix(vec3(0.37, 0.48, 0.59), vec3(0.51, 0.49, 0.46), margin.side);
  vec3 reflection = mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.992, 0.976), margin.side);
  float edge = distanceToFold + edgeShift;
  float shadow = 0.12 * bell((edge - 0.045) / 0.133) + 0.078 * foldSurface;
  color = mix(color, ink, fade * shadow);

  float core = bell((edge + 0.023) / max(0.022, 1.6 / margin.width));
  float spill = bell((edge + 0.074) / 0.080);
  float light = core * (0.51 + margin.sunlight * 0.21) + spill * 0.23;
  float flecks = dust(pixels, 0.51) * foldSurface;
  return mix(color, reflection, fade * (light + 0.26 * flecks));
}

vec3 aboutLakeLight(vec3 color, Margin margin) {
  float x = margin.across;
  float y = margin.height - mix(0.46, 0.59, margin.side);
  float fade = margin.fade * bell((x - 0.57) / 0.37) * bell(y / 0.31);
  float distanceToWater = max(0.36, 0.92 + 0.92 * y);
  // Project the ripples into depth so distant crests sit closer together.
  float span = mix(1.0, 1.75, smoothstep(230.0, 880.0, margin.width));
  vec2 water = vec2((x - 0.5) * span / distanceToWater, 1.0 / distanceToWater);
  float time = opticsTime * 0.68 + margin.side * 1.9;
  float wind = sin(9.4 * water.x + 7.2 * water.y + time * 0.61);
  float wave = 111.0 * water.y - time + 0.83 * wind
    + 0.51 * sin(16.0 * water.x - 5.8 * water.y - time * 0.74);
  float crest = cos(wave) + 0.30 * cos(wave * 0.59 + 7.6 * water.x + time * 1.18);
  // Catch the light only where the wind ripples turn toward the sky.
  float reflection = bell((crest - 1.02) / 0.22);
  float brokenLight = smoothstep(-0.75, 0.86, sin(10.9 * water.x - 9.2 * water.y + time * 0.85));
  float silver = reflection * (0.24 + 0.76 * brokenLight);
  vec3 waterTint = vec3(0.870, 0.921, 0.958);
  color = mix(color, waterTint, fade * (0.44 + 0.07 * cos(wave - 0.80)));
  return mix(color, vec3(0.995, 0.999, 1.0), fade * (0.21 * reflection + 0.57 * silver));
}

vec3 experienceWindowLight(vec3 color, Margin margin) {
  float height = margin.height - mix(0.40, 0.56, margin.side);
  float diagonal = margin.across - mix(0.55, 0.66, margin.side) + height * mix(0.87, -0.58, margin.side);
  diagonal += height * height * 0.21 + 0.021 * sin(opticsTime * 0.13);

  // The penumbra widens as light travels farther from the window.
  float softness = mix(0.14, 0.29, smoothstep(0.15, 0.77, margin.height));
  float shadow = bell((diagonal - 0.13) / (softness + 0.08));
  float lit = bell((diagonal + 0.05) / (softness * 0.84));
  float bounce = bell((diagonal + 0.28) / (softness + 0.20));
  float fade = margin.fade * bell(height / 0.40) * mix(1.0, 0.70, margin.side);
  color = mix(color, vec3(0.84, 0.83, 0.80), fade * shadow * 0.38);
  return mix(color, vec3(1.0, 0.997, 0.991), fade * (lit * (0.56 + 0.22 * margin.sunlight) + bounce * 0.18));
}

vec3 serviceCaustics(vec3 color, Margin margin) {
  float height = margin.height - mix(0.29, 0.51, margin.side);
  vec2 point = vec2(margin.across, height) * vec2(6.7, 6.3);
  float phase = opticsTime * 0.29 + margin.side * 1.2;
  point.x += 0.57 * sin(1.65*point.y + phase*0.72);
  point.y += 0.22 * sin(1.3*point.x - phase*0.53);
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
  float fade = margin.fade * bell((margin.across - 0.57) / 0.32) * bell(height / 0.38);
  fade *= mix(0.64, 1.0, margin.side);

  color = mix(color, vec3(0.87, 0.83, 0.75), fade * 0.38);
  vec3 warm = mix(vec3(1.0, 0.994, 0.976), vec3(1.0), margin.sunlight);
  return mix(color, warm, fade * (crest * (0.63 + 0.20 * margin.sunlight) + 0.15 * scattered));
}

vec3 pageMargins(vec2 pixels, vec3 color, float sunlight) {
  float side = step((marginEdges.x + marginEdges.y) * 0.5, pixels.x);
  float fromText = mix(marginEdges.x - pixels.x, pixels.x - marginEdges.y, side);
  float gutterWidth = mix(marginEdges.x, size.x - marginEdges.y, side);
  if (fromText <= 0.0 || gutterWidth <= 14.0) return color;

  float across = fromText / gutterWidth;
  float height = (pixels.y + min(scrollOffset, 420.0) * 0.025) / paperHeight;
  float fade = smoothstep(0.01, 0.36, across) * (1.0 - 0.63 * smoothstep(0.83, 1.0, across));
  fade *= smoothstep(14.0, 31.0, gutterWidth) * mix(0.45, 1.0, smoothstep(32.0, 145.0, gutterWidth));
  fade *= smoothstep(0.02, 0.16, height) * (1.0 - smoothstep(0.92, 1.64, height));
  if (fade <= 0.001) return color;

  Margin margin = Margin(across, side, height, gutterWidth, fade * mix(0.82, 1.0, sunlight), sunlight);
  color = daylightScattering(color, margin);
  vec3 delta = vec3(0.);
  if (pageLights.x > .001) delta += pageLights.x * (aboutLakeLight(color, margin) - color);
  if (pageLights.y > .001) delta += pageLights.y * (experienceWindowLight(color, margin) - color);
  if (pageLights.z > .001) delta += pageLights.z * (publicationFolds(pixels, color, margin) - color);
  if (pageLights.w > .001) delta += pageLights.w * (serviceCaustics(color, margin) - color);
  return color + delta;
}

`;
