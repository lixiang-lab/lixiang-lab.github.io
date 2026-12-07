import { marginLight } from "./margin-light";
import { paperLight } from "./paper-light";

export const vertex = `
varying vec2 uvScreen;
void main() {
  uvScreen=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

export const atmosphere = `
varying vec2 uvScreen;
uniform sampler2D overview, galaxy, stars;
uniform float phase, aspect, cameraTurn, detailMix;
uniform vec4 galaxyRegion;
vec3 nightField(vec2 p) {
  vec3 view=normalize(vec3(p.x*aspect*1.52+cameraTurn*.12,p.y*1.32,1.));
  vec2 plane=mat2(.798,-.603,.603,.798)*view.xy;
  vec2 skyUV=vec2(.565+atan(plane.x,view.z)/6.283185,.547+asin(plane.y)/3.141593);
  vec2 gUV=(skyUV-galaxyRegion.xy)/galaxyRegion.zw;
  // Move diffuse galactic light at a long spatial wavelength. Fine survey detail
  // and the separately sampled star catalogue stay at fixed celestial coordinates.
  vec2 flow=vec2(.015*sin(phase*.035), .007*(sin(phase*.029+3.*skyUV.x)-sin(3.*skyUV.x)));
  vec3 broad=textureLod(overview,skyUV,1.42).rgb;
  vec3 drifting=textureLod(overview,skyUV+flow,1.42).rgb;
  vec3 survey=detailMix<1. ? texture(overview,skyUV).rgb : vec3(0.);
  if (detailMix>0.) survey=mix(survey,texture(galaxy,gUV).rgb,detailMix);
  vec3 light=max(vec3(0.),survey+.80*(drifting-broad));
  float luminance=dot(light,vec3(.2126,.7152,.0722));
  vec3 grade=mix(vec3(.70,.83,1.06),vec3(1.02,.94,.83),smoothstep(.02,.22,luminance));
  float edge=1.-.19*smoothstep(.28,.74,length(p*vec2(.92,1.1)));
  // A soft shoulder reveals structure in the dust lanes and lets the stars stay sharp.
  vec3 sky=vec3(.005,.009,.017)+light*grade*(.83/(1.+luminance/.11));
  vec2 cell=floor(skyUV*vec2(720.,360.));
  float offset=fract(dot(cell,vec2(.61803,.43758)))*6.283185;
  float shimmer=.86+.14*sin(phase*.73+offset);
  return edge*sky+texture(stars,skyUV).rgb*vec3(.095,.102,.114)*shimmer;
}
void main() {
  vec2 p=uvScreen-.5;
  gl_FragColor = vec4(nightField(p), 1.);
}`;
export const daylight = `
varying vec2 uvScreen;
uniform vec2 size;
uniform vec2 marginEdges;
uniform float opticsTime, scrollOffset;
uniform vec4 pageLights;
uniform vec3 paper;
uniform float paperHeight;
${marginLight}
${paperLight}
void main() {
  gl_FragColor=vec4(clamp(paperSurface(vec2(uvScreen.x,1.-uvScreen.y)*size),0.,1.),1.);
}`;

export const composite = `
varying vec2 uvScreen;
uniform sampler2D background, daylight;
uniform vec2 size, marginEdges;
uniform vec4 holes[2];
uniform float night, transit, direction;
void main(){
 if(night<=0. && transit<.001) {
   gl_FragColor=texture2D(daylight,uvScreen);
   return;
 }
 vec2 px=uvScreen*size, offset=vec2(0.);
 float ring=0.,shadow=0.;
 vec3 fire=mix(vec3(1.9,.72,.19),vec3(.46,1.16,2.4),step(direction,0.));
 for(int i=0;i<2;i++){
   if(holes[i].z<1.||transit<.001)continue;
   vec2 d=(px-holes[i].xy)/holes[i].z;float r=max(length(d),.001),b=transit*.28;
   offset+=d/r*min(.12,b*b/(r+.03))*holes[i].z*(1.-smoothstep(.15,1.25,r));
   float disk=length(vec2(d.x,(d.y-.12*d.x)*3.7));
   float arc=length(vec2(d.x*1.15,d.y-.04));
   ring+=transit*(exp(-abs(disk-2.1*b)*43.)*(.75-.38*tanh(d.x*5.))+smoothstep(0.,.11,d.y)*.72*exp(-abs(arc-1.18*b)*57.)+.20*exp(-abs(r-b)*100.));
   shadow=max(shadow,transit*(1.-smoothstep(b*.86,b,r)));
 }
 vec2 skyUV=clamp(uvScreen+offset/size,0.,1.);
 vec3 color=texture2D(background,skyUV).rgb;
 float readingWidth=min(110.,(marginEdges.y-marginEdges.x)*.27);
 if(readingWidth>1.) {
   float reading=smoothstep(marginEdges.x-readingWidth,marginEdges.x+readingWidth,px.x)*
     (1.-smoothstep(marginEdges.y-readingWidth,marginEdges.y+readingWidth,px.x));
   color*=1.-.25*reading;
 }
 color=mix(color,vec3(.001,.002,.004),shadow)+fire*ring;
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 if(night<1.) {
   vec3 sheet=texture2D(daylight,skyUV).rgb;
   sheet=mix(sheet,vec3(.015,.015,.018),shadow)+fire*ring;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,clamp(sheet,0.,1.),pow(1.-night,1.55));
 }
}`;
