// Cast sun and sky illumination into a low-resolution, linearly filtered field.
export const opticalField = `
varying vec2 uvScreen;
uniform vec2 size;
uniform float opticsTime, scenicMargin;
uniform vec4 pageLights;

// Distance to a leaf along a gently curved midrib. Dot products against
// constant axes let the compiler fold the scale and direction of each blade.
float leaf(vec2 p, vec2 stem, vec2 tip, float width, float arch) {
  vec2 d = tip - stem;
  float z = clamp(dot(p - stem, d) / dot(d, d), 0., 1.);
  float taper = 4. * z * (1. - z);
  vec2 bend = vec2(-d.y, d.x) * arch * taper;
  return length(p - stem - d*z - bend) - width * taper;
}

// A spray of leaves shares one flexible twig. Blend distances first so
// overlapping silhouettes have the same density as a single occluder.
float spray(vec2 p, float softness) {
  float m = leaf(p, vec2(-.076, -.041), vec2(.311, .201), .004, -.065);
  m = min(m, leaf(p, vec2(.036, .003), vec2(.060, .119), .021, -.09));
  m = min(m, leaf(p, vec2(.085, .027), vec2(.177, -.024), .017, -.02));
  m = min(m, leaf(p, vec2(.109, .040), vec2(.178, .177), .021, .09));
  m = min(m, leaf(p, vec2(.137, .057), vec2(.282, .002), .026, -.015));
  m = min(m, leaf(p, vec2(.202, .103), vec2(.213, .197), .016, -.16));
  m = min(m, leaf(p, vec2(.223, .118), vec2(.339, .069), .021, -.132));
  m = min(m, leaf(p, vec2(.245, .138), vec2(.278, .249), .022, .085));
  m = min(m, leaf(p, vec2(.291, .181), vec2(.403, .209), .013, -.17));
  return 1. - smoothstep(-softness, softness, m);
}

void main() {
  float ratio = size.x / size.y;
  float aspect = clamp(ratio, .90, 1.82);
  float y = 1. - uvScreen.y;
  vec2 p = vec2(uvScreen.x * aspect, y * mix(1.63, 1., smoothstep(.60, 1.35, ratio)));
  float t = opticsTime * .30;
  float h = p.y;

  // Keep the slant of the window fixed. The soft edge of the sun widens
  // with distance as the projection crosses the desk.
  float u = p.x - .67*h;
  float penumbra = .045 + .195*h;
  vec2 bounds = vec2(-.103, .352);
  vec2 edge = smoothstep(bounds - penumbra, bounds + penumbra, vec2(u));
  float sash = 1. - smoothstep(.008, .092 + .15*h, abs(u - .042));
  float opening = (edge.x - edge.y) * (1. - .75*sash);
  float strength = mix(.74, 1., smoothstep(20., 210., scenicMargin));
  float reach = exp(-2.4*(u - .096)*(u - .096) - 1.62*h*h);

  float canopy = 0.;
  if (p.x < .78 && h < .56) {
    // Near leaves cast the sharpest shadows. Let their tips move more
    // than their bases, with the distant branches slightly out of phase.
    float wind = .019*sin(1.12*t + .41) + .004*sin(2.38*t);
    float gust = .017*cos(.93*t + 1.4*h) + .004*sin(2.75*t + 8.*p.x);
    vec2 q = p + vec2(wind, gust) * (2.*p.x + h);
    float foreground = spray(q, .011 + .052*h + .003*sin(15.*q.x));
    vec2 r = mat2(.91, .4, -.4, .91) * (p - vec2(-.119, .195)) * 1.05;
    float behind = spray(r - vec2(gust, wind), .023 + .078*h);
    vec2 s = mat2(.99, -.12, .12, .99) * (p - vec2(.313, -.095));
    float high = spray(s + vec2(.7*wind, gust), .031 + .14*h);
    canopy = (1. - (1. - foreground*.93)*(1. - behind*.73)*(1. - high*.65))
           * (1. - smoothstep(.35, .74, length(p)));
  }

  float sun = opening * (1. - canopy);
  float shade = reach * strength * (.48*(1. - opening) + canopy*(.33 + .60*opening))
              * (1. - smoothstep(.10, .92, h));
  float sky = exp(-2.3*p.x*p.x - h*h) * (1. - .90*sun);
  float exposure = dot(pageLights, vec4(1., .94, 1.08, .98));
  gl_FragColor = vec4(shade, sun*reach*exposure, sky, 1.);
}
`;
