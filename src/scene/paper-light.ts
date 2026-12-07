// Broad reflected light over a matte surface, in display space.
export const paperLight = `
float softReflection(vec2 point, vec2 center, vec2 spread) {
  vec2 offset = (point - center) / spread;
  return exp(-dot(offset, offset));
}

vec3 paperSurface(vec2 pixels) {
  vec2 point = pixels / vec2(size.x, paperHeight);
  float top = (1.0 - smoothstep(0.70, 1.45, point.y))
    * (1.0 - 0.23 * smoothstep(120.0, 900.0, scrollOffset));
  float mobile = mix(0.78, 1.0, smoothstep(400.0, 1000.0, size.x));
  vec3 color = paper;
  float fill = 0.0;

  if (top > 0.0) {
    float drift = 0.052 * sin(opticsTime * 0.17);
    float lightSide = mix(0.78, 0.23, pageLights.y);
    vec2 key = vec2(lightSide + drift, -0.17 + 0.08 * pageLights.w);
    vec2 bounce = vec2(1.0 - lightSide - drift, 0.25 + 0.10 * pageLights.z);

    // Keep the reading area bright while the reflected light falls off at the edges.
    float side = 1.0 - smoothstep(0.0, 0.40, min(point.x, 1.0 - point.x));
    float shade = side * softReflection(point, vec2(0.42, 0.49), vec2(0.72, 0.42));
    fill = softReflection(point, key, vec2(0.43, 0.69));
    float indirect = softReflection(point, bounce, vec2(0.27, 0.47));

    color = mix(color, vec3(0.938, 0.944, 0.951), shade * 0.56 * mobile);
    color = mix(color, vec3(1.0, 0.996, 0.982), indirect * 0.45);
    color = mix(color, vec3(1.0, 1.0, 0.998), fill * 0.70);
    // The warm reflection is mostly outside the viewport and feathers into the margin.
    vec2 spill = vec2(mix(1.04, -0.04, pageLights.y),
      0.28 + 0.13 * pageLights.z + 0.12 * pageLights.w + drift * 2.0);
    float reflection = softReflection(point, spill, vec2(0.15, 0.35));
    color = mix(color, vec3(1.0, 0.978, 0.934), reflection * 0.63 * mobile);
    color = mix(paper, color, top);
  }

  color = pageMargins(pixels, color, fill);

  // Static grain moves with the paper and stays below the contrast of the type.
  vec2 sheetPixel = pixels + vec2(0.0, scrollOffset);
  float fineGrain = grain(floor(sheetPixel * 0.72)) - 0.5;
  return color + vec3(fineGrain * 0.006);
}
`;
