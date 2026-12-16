// Exposed paper lit by the same field that illuminates the night scene.
export const paperLight = `
uniform vec3 paper;

vec3 litPaper(vec2 uv, vec4 glass, float leakedLight, vec2 motes) {
  // Ambient shadows cool the paper. Refracted sunlight warms the lit side.
  float density = glass.b;
  float rim = glass.a;
  float path = length(glass.rg - vec2(128.0 / 255.0));
  vec2 fromSun = (uv - vec2(0.22, 1.02)) / vec2(0.51, 0.52);
  vec3 color = mix(paper, vec3(1.0, 0.989, 0.959), exp(-dot(fromSun, fromSun)) * 0.53);
  color = mix(color, vec3(0.755, 0.811, 0.870), density * 0.56);
  color = mix(color, vec3(0.70, 0.76, 0.82), min(0.10, path * 0.62) * (1.0 - rim));
  color = mix(color, vec3(1.0, 0.955, 0.843), max(0.0, leakedLight - density * 0.68) * 0.76);
  color = mix(color, vec3(1.0, 0.964, 0.865), min(0.96, rim * 1.15));
  color = mix(color, vec3(0.79, 0.67, 0.49), motes.g * 0.37);
  color = mix(color, vec3(1.0, 0.993, 0.95), motes.r * 0.62);
  return mix(paper, color, sunlightStrength);
}
`;
