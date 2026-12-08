// Exposed paper lit by the same field that illuminates the night scene.
export const paperLight = `
uniform vec3 paper;

vec3 litPaper(vec2 uv, vec4 glass, float leakedLight, vec2 motes) {
  // Light warms the paper around the refracting edge of the glass. The
  // strongest reflections have a pale gold core and a soft amber falloff.
  float density = glass.b;
  float rim = glass.a;
  float path = length(glass.rg - vec2(128.0 / 255.0));
  vec2 fromSun = (uv - vec2(0.22, 1.02)) / vec2(0.51, 0.52);
  vec3 color = mix(paper, vec3(1.0, 0.989, 0.959), exp(-dot(fromSun, fromSun)) * 0.53);
  color = mix(color, vec3(0.918, 0.839, 0.700), density * 0.68);
  color = mix(color, vec3(0.822, 0.748, 0.641), min(0.12, path * 0.82) * (1.0 - rim));
  color = mix(color, vec3(1.0, 0.978, 0.902), leakedLight * 0.60);
  color = mix(color, vec3(1.0, 0.995, 0.963), min(0.93, rim * 0.83));
  color = mix(color, vec3(0.79, 0.67, 0.49), motes.g * 0.37);
  color = mix(color, vec3(1.0, 0.993, 0.95), motes.r * 0.62);
  return mix(paper, color, sunlightStrength);
}
`;
