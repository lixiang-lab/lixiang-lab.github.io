const meteorPeriod = 9.8;
const meteorOffset = 6.75;
const meteorSpread = 1.1;
const meteorDuration = 1.42;

// A low-resolution pass integrates light through a continuous density field.
// Stars and meteors are drawn into a separate, sharper target.
export const atmosphere = `
varying vec2 uvScreen;
uniform float phase, aspect, cameraTurn;

float fogDensity(vec3 p) {
  float drift = phase * .035;
  float curl = .14 * sin(2.7*p.x + 1.2*p.z - drift)
    + .065 * sin(5.6*p.x - 2.3*p.z + .7*p.y + drift);
  float height = (p.y + .27 + curl) / (.47 + .045 * p.z);
  float depth = (p.z - 2.24) / 1.33;
  float clouds = .48 + .22*sin(2.5*p.x - 1.6*p.z + p.y)
    + .14*sin(5.0*p.x + 2.9*p.z + 2.1*p.y + drift)
    + .10*sin(8.6*p.x - 3.4*p.z + 5.1*p.y + .9*sin(3.0*p.y));
  return max(0., clouds) * exp(-height*height - depth*depth);
}

vec3 airLight(vec2 p) {
  vec3 ray = normalize(vec3(p.x * min(aspect, 2.2)*.88 + cameraTurn*.10, p.y*.72, 1.));
  vec3 source = normalize(vec3(-.72,.32,1.));
  float forward = .35 + .65*pow(max(0.,dot(ray,source)), 5.);
  float transmit = 1.;
  vec3 haze = vec3(0.);
  for (int i=0; i<8; ++i) {
    float t = .68 + .39*(float(i)+.5);
    vec3 point = ray*t;
    float absorb = 1. - exp(-fogDensity(point)*.34);
    float warmth = .5+.5*sin(point.x*.83 + point.y*.61 + point.z*.69 + phase*.028);
    vec3 incident = mix(vec3(.037,.083,.163), vec3(.103,.064,.133), warmth);
    haze += transmit*absorb*incident*forward;
    transmit *= 1.-absorb;
  }
  float shoulder = smoothstep(.10,.90,abs(p.x));
  float lower = 1.-smoothstep(-.80,.74,p.y);
  vec3 clearSky = mix(vec3(.0042,.0077,.018), vec3(.007,.014,.025), lower);
  return clearSky + haze*mix(.36,1.04,shoulder);
}

void main() {
  gl_FragColor=vec4(airLight(uvScreen*2.-1.),1.);
}`;

export const starVertex = `
attribute vec2 variation;
uniform float phase, aspect, cameraTurn, pointScale;
varying vec3 starlight;
varying float focus;

void main() {
  float depth = position.z;
  float seed = variation.x;
  float size = variation.y;
  vec2 point = position.xy;
  point.x += cameraTurn*.10*depth;
  point.y += .005*depth*sin(phase*.079 + seed*6.283185);
  gl_Position = vec4(point.x/aspect,point.y,0.,1.);
  float pulse = .78 + .22*sin(phase*(1.2+1.6*seed)+seed*39.7);
  float edge = smoothstep(.30,.94,abs(point.x/aspect));
  vec3 tint = mix(vec3(.62,.79,1.),vec3(1.,.85,.69),step(.72,seed));
  starlight = tint * mix(.082,.61,size*size) * pulse * mix(.62,1.,edge);
  focus = mix(1.,.62,depth*depth);
  gl_PointSize = max(1.5,pointScale*(1.55 + size*3.6 + .9*depth));
}`;

export const starFragment = `
varying vec3 starlight;
varying float focus;
void main() {
  vec2 p = gl_PointCoord*2.-1.;
  float d = dot(p,p);
  float core = exp(-d*mix(6.,19.,focus));
  float halo = .145*exp(-d*3.6);
  float sky = min(1.,core+halo)*(1.-smoothstep(.65,1.,d));
  gl_FragColor = vec4(starlight,sky);
}`;

export const meteorVertex = `
uniform float phase, aspect;
varying vec2 trail;
varying float brightness;

void main() {
  float slot = floor((phase+${meteorOffset})/${meteorPeriod});
  float seed = fract(sin(slot*17.731+13.13)*43758.5453);
  float age = (mod(phase+${meteorOffset},${meteorPeriod})-${meteorSpread}*seed)/${meteorDuration};
  if (age <= 0. || age >= 1.) {
    gl_Position = vec4(2.,2.,0.,1.);
    brightness = 0.;
    trail = vec2(0.);
    return;
  }
  float side = step(.46,seed)*2.-1.;
  vec2 axis = normalize(vec2(-side*.62,-.49));
  vec2 normal = vec2(-axis.y,axis.x);
  vec2 head = vec2(side*(.91-.10*seed)*aspect,.80+.12*seed);
  float travel = min(.58,aspect*.67);
  head += axis * (travel*age);
  trail = vec2(position.x*.5+.5,position.y);
  float trailLength = min(.27,aspect*.36)*smoothstep(0.,.22,age)+.04;
  vec2 point = head+axis*(trail.x-1.)*trailLength+normal*trail.y*min(.037,aspect*.06);
  brightness = smoothstep(0.,.14,age)*(1.-smoothstep(.60,1.,age));
  gl_Position = vec4(point/vec2(aspect,1.),0.,1.);
}`;

export const meteorFragment = `
varying vec2 trail;
varying float brightness;

void main() {
  float t = trail.x;
  float core = exp(-trail.y*trail.y*mix(80.,32.,t))*pow(t,2.2);
  float wake = exp(-trail.y*trail.y*6.) * pow(t,2.)*.26;
  float head = exp(-pow((1.-t)/.11,2.)-trail.y*trail.y*17.);
  float edge = (1.-smoothstep(.93,1.,t))*(1.-smoothstep(.64,1.,abs(trail.y)));
  vec3 color = mix(vec3(.42,.61,1.),vec3(.97,.89,.73),head);
  gl_FragColor = vec4(color, min(1.,brightness*edge*(core*.64+wake+head*.55)));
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

// The particle pass runs faster for the whole window in which a meteor can appear.
export function meteorPassing(seconds: number) {
  return (seconds + meteorOffset) % meteorPeriod < meteorSpread + meteorDuration;
}
