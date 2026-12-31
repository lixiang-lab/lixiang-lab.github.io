// The paper colour comes from the same CSS token used before WebGL is ready.
export const paperLight = `
uniform vec3 paper;

vec3 litPaper(vec2 uv) {
  vec3 field = texture2D(optics, uv).rgb;
  // Red stores the penumbra, green direct sunlight, blue sky exposure.
  // Occlusion removes more warm light than cool skylight.
  vec3 ivory = paper - vec3(0., 1., 3.) / 255.;
  vec3 incident = ivory * ivory
                - field.r * vec3(.263, .188, .104)
                - field.b * vec3(.013, .004, -.009)
                + field.g * vec3(.083, .037, .011);
  return sqrt(clamp(incident, 0., 1.));
}
`;
