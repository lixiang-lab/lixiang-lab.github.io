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

vec3 publicationFolds(vec2 pixels, vec3 color, Margin margin) {
  float vertical = margin.height - mix(0.46, 0.37, margin.side);
  float fade = margin.fade * bell(vertical / 0.30);

  float fold = 0.58 + 0.22 * sin(vertical * 4.7 + mix(0.2, 2.65, margin.side));
  fold += 0.055 * sin(vertical * 10.5 - opticsTime * 0.12 + margin.side);
  float distanceToFold = margin.across - fold;

  float foldSurface = bell(distanceToFold / 0.15);
  float slope = 2.1 * distanceToFold / 0.15 * foldSurface;
  vec3 normal = normalize(vec3(slope, -0.22 * slope, 1.0));
  vec2 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.46).xy;
  float edgeShift = ray.x * min(0.13, 44.0 / margin.width);

  vec3 ink = mix(vec3(0.37, 0.48, 0.59), vec3(0.51, 0.49, 0.46), margin.side);
  vec3 reflection = mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.992, 0.976), margin.side);
  float edge = distanceToFold + edgeShift;
  float shadow = 0.13 * bell((edge - 0.045) / 0.102) + 0.08 * foldSurface;
  color = mix(color, ink, fade * shadow);

  float core = bell((edge + 0.023) / 0.018);
  float spill = bell((edge + 0.068) / 0.065);
  float light = core * (0.42 + margin.sunlight * 0.22) + spill * 0.22;
  float flecks = dust(pixels, 0.51) * foldSurface;
  return mix(color, reflection, fade * (light + 0.26 * flecks));
}

vec3 aboutMotes(vec2 pixels, vec3 color, Margin margin) {
  float height = margin.height - mix(0.40, 0.55, margin.side);
  float trail = 0.53 + 0.18 * sin(5.8 * height + 1.6 * margin.side - opticsTime * 0.11);
  float fade = margin.fade * bell((margin.across - trail) / 0.24) * bell(height / 0.27);
  float near = dust(pixels, 0.82);
  float focus = dust(pixels, 0.46);
  float far = dust(pixels, 0.11);

  vec3 haze = mix(vec3(0.79, 0.82, 0.83), vec3(0.82, 0.81, 0.79), margin.side);
  color = mix(color, haze, fade * 0.24);
  float sunbeam = bell((margin.across - trail + height * 0.29) / 0.17);
  float glint = focus * sunbeam;
  color = mix(color, vec3(0.55, 0.54, 0.52), fade * focus * 0.40);
  return mix(color, vec3(1.0, 0.995, 0.982), fade * (0.70 * near + 0.22 * far + 0.41 * glint));
}

vec3 experienceWindowLight(vec3 color, Margin margin) {
  float height = margin.height - mix(0.40, 0.56, margin.side);
  float diagonal = margin.across - mix(0.55, 0.66, margin.side) + height * mix(0.87, -0.58, margin.side);
  diagonal += height * height * 0.21 + 0.021 * sin(opticsTime * 0.13);

  // The penumbra widens as light travels farther from the window.
  float softness = mix(0.09, 0.24, smoothstep(0.15, 0.77, margin.height));
  float shadow = bell((diagonal - 0.13) / (softness + 0.08));
  float lit = bell((diagonal + 0.05) / (softness * 0.84));
  float bounce = bell((diagonal + 0.28) / (softness + 0.20));
  float fade = margin.fade * bell(height / 0.34) * mix(1.0, 0.62, margin.side);
  color = mix(color, vec3(0.56, 0.67, 0.68), fade * shadow * 0.23);
  return mix(color, vec3(1.0, 0.997, 0.991), fade * (lit * (0.56 + 0.22 * margin.sunlight) + bounce * 0.18));
}

vec3 serviceCaustics(vec3 color, Margin margin) {
  float height = margin.height - mix(0.29, 0.51, margin.side);
  vec2 point = vec2(margin.across, height) * vec2(6.7, 6.3);
  float phase = opticsTime * 0.09 + margin.side * 1.2;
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

  color = mix(color, vec3(0.63, 0.63, 0.61), fade * 0.17);
  vec3 warm = mix(vec3(1.0, 0.994, 0.976), vec3(1.0), margin.sunlight);
  return mix(color, warm, fade * (crest * (0.63 + 0.20 * margin.sunlight) + 0.15 * scattered));
}

vec3 pageMargins(vec2 pixels, vec3 color, float sunlight) {
  float side = step((marginEdges.x + marginEdges.y) * 0.5, pixels.x);
  float fromText = mix(marginEdges.x - pixels.x, pixels.x - marginEdges.y, side);
  float gutterWidth = mix(marginEdges.x, size.x - marginEdges.y, side);
  if (fromText <= 0.0 || gutterWidth <= 65.0) return color;

  float across = fromText / gutterWidth;
  float height = (pixels.y + min(scrollOffset, 400.0) * 0.035) / paperHeight;
  float fade = smoothstep(0.12, 0.38, across) * (1.0 - smoothstep(0.83, 1.0, across));
  fade *= smoothstep(65.0, 300.0, gutterWidth) * smoothstep(0.08, 1.30, opticsTime);
  fade *= smoothstep(0.05, 0.22, height);

  Margin margin = Margin(across, side, height, gutterWidth, fade * mix(0.55, 1.0, sunlight), sunlight);
  vec3 delta = vec3(0.);
  if (pageLights.x > .001) delta += pageLights.x * (aboutMotes(pixels, color, margin) - color);
  if (pageLights.y > .001) delta += pageLights.y * (experienceWindowLight(color, margin) - color);
  if (pageLights.z > .001) delta += pageLights.z * (publicationFolds(pixels, color, margin) - color);
  if (pageLights.w > .001) delta += pageLights.w * (serviceCaustics(color, margin) - color);
  return color + delta;
}

`;
