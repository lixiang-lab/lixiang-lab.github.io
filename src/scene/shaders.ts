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
uniform sampler2D galaxy, stars;
uniform float night, phase, aspect, cameraTurn;
uniform vec4 galaxyRegion;
vec3 nightField(vec2 p) {
  vec3 view=normalize(vec3(p.x*aspect*1.52+cameraTurn*.085,p.y*1.32,1.));
  vec2 plane=mat2(.798,-.603,.603,.798)*view.xy;
  vec2 skyUV=vec2(.565+atan(plane.x,view.z)/6.283185,.547+asin(plane.y)/3.141593);
  vec2 gUV=(skyUV-galaxyRegion.xy)/galaxyRegion.zw;
  // Move diffuse galactic light at a long spatial wavelength. Fine survey detail
  // and the separately sampled star catalogue stay at fixed celestial coordinates.
  float diffuseLod=max(0.,log2(float(textureSize(galaxy,0).x)/(384.*galaxyRegion.z)));
  vec2 flow=vec2(.012*sin(phase*.014), .005*(sin(phase*.011+3.*skyUV.x)-sin(3.*skyUV.x)));
  flow/=galaxyRegion.zw;
  vec3 broad=textureLod(galaxy,gUV,diffuseLod).rgb;
  vec3 drifting=textureLod(galaxy,gUV+flow,diffuseLod).rgb;
  vec3 survey=texture(galaxy,gUV).rgb;
  vec3 light=max(vec3(0.),survey+.80*(drifting-broad))*vec3(.78,.86,1.04);
  float luminance=dot(light,vec3(.2126,.7152,.0722));
  // One photographic shoulder for the entire sky. Dust lanes retain local contrast.
  vec3 sky=vec3(.006,.010,.019)+light*(.78/(1.+luminance/.095));
  return sky+texture(stars,skyUV).rgb*.065;
}
void main() {
  vec2 p=uvScreen-.5;
  vec3 color = night > 0. ? nightField(p) : vec3(0.);
  gl_FragColor = vec4(color, 1.);
}`;
export const composite = `
varying vec2 uvScreen;
uniform sampler2D background;
uniform vec2 size;
uniform vec4 holes[2];
uniform float night, transit, direction;
uniform vec2 marginEdges;
uniform float opticsTime, scrollOffset;
uniform vec4 pageLights;
uniform vec3 paper;
uniform float paperHeight;
${marginLight}
${paperLight}
void main(){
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
 color=mix(color,vec3(.001,.002,.004),shadow)+fire*ring;
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 if(night<1.) {
   vec3 sheet=paperSurface(vec2(skyUV.x,1.-skyUV.y)*size);
   sheet=mix(sheet,vec3(.015,.015,.018),shadow)+fire*ring;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,clamp(sheet,0.,1.),pow(1.-night,1.55));
 }
}`;
