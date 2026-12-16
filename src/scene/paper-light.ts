// Exposed paper lit by the same field that illuminates the night scene.
export const paperLight = `
uniform vec3 paper;

vec3 litPaper(vec2 uv, vec4 glass, float leakedLight, vec2 motes) {
  // Work in linear light. Occlusion removes direct light first, leaving a
  // small contribution from the blue sky in the penumbra.
  float shadow = glass.b;
  vec2 slope = glass.rg - vec2(128.0 / 255.0);
  float bend = length(slope);
  float focus = max(0.0, shadow - leakedLight);
  float shade = 0.39 * shadow + 0.53 * bend + 0.14 * motes.g;
  float gain = 0.33 * glass.a + 0.52 * focus + 0.17 * motes.r;
  vec3 radiance = paper * paper - shade * vec3(1.0, 0.84, 0.65);
  radiance += vec3(gain);
  // Subtle dispersion only where the surface bends.
  radiance += vec3(-0.12, 0.035, 0.18) * slope.x;
  return mix(paper, sqrt(clamp(radiance, 0.0, 1.0)), sunlightStrength);
}
`;
