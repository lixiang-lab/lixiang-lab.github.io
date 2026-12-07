import { marginLight } from "./margin-light";
import { paperLight } from "./paper-light";

export const vertex = `
varying vec2 uvScreen;
void main() {
  uvScreen=uv;
  gl_Position=vec4(position.xy,0.,1.);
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
uniform sampler2D background, nightParticles, daylight;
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
 vec3 sparks=texture2D(nightParticles,skyUV).rgb;
 float readingWidth=min(110.,(marginEdges.y-marginEdges.x)*.27);
 if(readingWidth>1.) {
   float reading=smoothstep(marginEdges.x-readingWidth,marginEdges.x+readingWidth,px.x)*
     (1.-smoothstep(marginEdges.y-readingWidth,marginEdges.y+readingWidth,px.x));
   color*=1.-.25*reading;
   sparks*=1.-.53*reading;
 }
 color+=sparks;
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
