// The same inclined galactic coordinate system also controls the density
// of distant stars. Positive y points down from the top of the viewport.
const galactic = `
vec2 galaxy(vec2 uv) {
  float x = (uv.x - .245)*min(aspect,2.2) + (cameraTurn+.44)*.06;
  float y = 1. - uv.y;
  return vec2(x + .46*y, y - .46*x);
}
`;

// Sample a softly lit stellar halo behind a closer dust lane. Both drift
// independently in this small render target; the stars stay sharp.
export const atmosphere = `
varying vec2 uvScreen;
uniform float phase, aspect, cameraTurn, night;
${galactic}

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}

float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
}

void main() {
  vec2 p = galaxy(uvScreen);
  float horizon = 1.-smoothstep(.0,1.,uvScreen.y);
  vec3 sky = mix(vec3(.0095,.013,.023), vec3(.014,.021,.036), horizon);
  float extent = dot(p*vec2(2.8,1.5), p*vec2(2.8,1.5));
  if (extent < 6.) {
    vec2 q = p * vec2(6.,4.) + vec2(4.7,2.1);
    float t = phase*.005;
    float farCloud = cloud(q + vec2(t,-.6*t));
    float medium = cloud(q*2.8 + vec2(.4*t,t));
    float dust = cloud(q*7.4 + vec2(-1.2*t,t));
    float filament = cloud(q*16. + vec2(-t,.7*t));
    float veil = farCloud*.45 + medium*.31 + dust*.17 + filament*.07;
    float across = p.x + .105*(veil-.5);
    float rim = exp(-36.*across*across);
    float lane = exp(-455.*across*across)*smoothstep(.18,.78,medium);
    float density = (.30 + .87*rim) * (.24 + 1.28*veil) * (1.-.61*lane);
    float envelope = exp(-extent)*(1.-smoothstep(4.,6.,extent));
    vec3 light = mix(vec3(.012,.032,.062),vec3(.031,.022,.048),farCloud);
    sky += light*density*envelope;
  }
  // Reuse the haze target's free alpha for the fine edges of high cirrus.
  // The composite lights them continuously as the sun crosses the horizon.
  float cirrus = 0.;
  if (night > .01 && night < .98 && uvScreen.y < .56) {
    vec2 wind = uvScreen*vec2(4.6*aspect,25.) + vec2(phase*.016,1.1*uvScreen.x);
    wind.y += 1.3*cloud(wind*vec2(.47,.14) + 3.7);
    float bank = .65*cloud(wind) + .35*cloud(wind*vec2(1.83,3.6)+4.5);
    cirrus = smoothstep(.46,.85,bank)*(1.-smoothstep(.18,.56,uvScreen.y));
  }
  // Preserve fine gradations in the unsigned-byte fallback target.
  gl_FragColor=vec4(sky*8.,cirrus);
}`;

export const starVertex = `
attribute vec2 variation;
uniform float phase, aspect, cameraTurn, pointScale;
varying vec3 starlight;
varying float focus, coreScale, glint;
${galactic}

void main() {
  float depth = position.z;
  float seed = variation.x;
  float size = variation.y;
  vec2 point = position.xy;
  point.x = (point.x + cameraTurn*.046*depth)/aspect;
  gl_Position = vec4(point,0.,1.);
  vec2 band = galaxy(.5 + .5*point);
  float cluster = exp(-28.*band.x*band.x);
  float density = smoothstep(.25,.62,depth + .48*cluster);
  // Independent rates and phases keep the sky from pulsing as a single
  // layer. Reduce the effect near the text and on portrait displays.
  float margin = smoothstep(.58,.82,abs(point.x)) * mix(.28,1.,smoothstep(.54,1.15,aspect));
  float wave = .70*sin(phase*(.71+1.12*depth)+seed*31.41)
             + .30*sin(phase*(1.35+1.79*seed)+depth*18.8);
  float pulse = 1. + (.06*size + .78*margin*smoothstep(.13,.55,size))*wave;
  vec3 tint = mix(vec3(.74,.85,1.),vec3(1.,.9,.74),step(.81,seed));
  starlight = tint * (.082 + .60*size*size) * pulse * density;
  focus = mix(1.,.77,depth*depth);
  // Reserve space for diffraction only on bright outer stars. Keep the
  // sprite footprint fixed as it twinkles so the core never jumps a pixel.
  float bright = margin * smoothstep(.75,.98,size);
  float diameter = max(1.7,pointScale*(2.05 + size*3.0 + .5*depth));
  gl_PointSize = diameter + pointScale*7.8*bright;
  coreScale = gl_PointSize/diameter;
  glint = bright*smoothstep(.10,.87,wave);
}`;

export const starFragment = `
varying vec3 starlight;
varying float focus, coreScale, glint;
void main() {
  vec2 p = gl_PointCoord*2.-1.;
  float r2 = dot(p,p);
  float d = r2*coreScale*coreScale;
  float core = exp(-d*mix(5.5,15.,focus));
  float halo = .085*exp(-d*3.6);
  float sky = (core+halo)*(1.-smoothstep(.65,1.,d));
  if (glint > 0.) {
    float axis = min(abs(p.x+.23*p.y),abs(p.y-.23*p.x));
    float rays = exp(-151.*axis*axis - 2.6*r2);
    sky += glint*(.23*rays + .042*exp(-4.*r2))*(1.-smoothstep(.5,1.,r2));
  }
  gl_FragColor = vec4(starlight,min(1.,sky));
}`;

export function starField(count: number) {
  const positions = new Float32Array(count * 3);
  const variation = new Float32Array(count * 2);
  // A fixed seed keeps the star field continuous through route changes and reloads.
  let state = 143097;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  for (let index = 0; index < count; index++) {
    positions.set([random() * 5.5 - 2.75, random() * 2.3 - 1.15, random()], index * 3);
    variation.set([random(), random() ** 2.8], index * 2);
  }
  return { positions, variation };
}
