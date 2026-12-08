import { paperLight } from "./paper-light";

export const vertex = `
varying vec2 uvScreen;
void main() {
  uvScreen=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

export const composite = `
varying vec2 uvScreen;
uniform sampler2D background, nightParticles, optics, suspendedParticles;
uniform vec2 size, marginEdges;
uniform vec4 holes[2];
uniform float night, transit, direction;
const float sunlightStrength = 0.76;
const float auroraStrength = 0.54;
${paperLight}

void main(){
 if(night<=0. && transit<.001) {
   vec4 glass=texture2D(optics,uvScreen);
   vec2 offset=(glass.rg-vec2(128./255.))*(110.*sunlightStrength)/size;
   vec2 view=clamp(uvScreen+offset,0.,1.);
   float scattered=texture2D(optics,view).b;
   vec2 motes=texture2D(suspendedParticles,view).rg;
   gl_FragColor=vec4(litPaper(uvScreen,glass,scattered,motes),1.);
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
 vec4 glass=texture2D(optics,skyUV);
 vec2 lens=(glass.rg-vec2(128./255.))*(110.*mix(sunlightStrength,auroraStrength,night))/size;
 vec2 view=clamp(skyUV+lens,0.,1.);
 vec3 color=texture2D(background,view).rgb;
 vec3 sparks=texture2D(nightParticles,view).rgb;
 if(dot(lens*size,lens*size)>.6) {
   sparks.r=texture2D(nightParticles,clamp(view+.13*lens,0.,1.)).r;
   sparks.b=texture2D(nightParticles,clamp(view-.16*lens,0.,1.)).b;
 }
 float scattered=texture2D(optics,view).b;
 vec2 motes=texture2D(suspendedParticles,view).rg;
 float readingWidth=min(110.,(marginEdges.y-marginEdges.x)*.27);
 if(readingWidth>1.) {
   float reading=smoothstep(marginEdges.x-readingWidth,marginEdges.x+readingWidth,px.x)*
     (1.-smoothstep(marginEdges.y-readingWidth,marginEdges.y+readingWidth,px.x));
   color*=1.-.10*reading;
   sparks*=1.-.53*reading;
 }
 float altitude=smoothstep(.52,.96,skyUV.y);
 vec3 aurora=mix(vec3(.20,.95,.53),vec3(.36,.54,.94),altitude);
 vec3 airglow=mix(vec3(.20,.77,.61),vec3(.53,.32,.86),altitude);
 color+=sparks+auroraStrength*(airglow*.079*scattered+aurora*.136*glass.a
   +mix(aurora,vec3(.87,.96,1.),.55)*motes.r*.19);
 color=mix(color,vec3(.001,.002,.004),shadow)+fire*ring;
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 if(night<1.) {
   vec3 sheet=litPaper(skyUV,glass,scattered,motes);
   sheet=mix(sheet,vec3(.015,.015,.018),shadow)+fire*ring;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,clamp(sheet,0.,1.),pow(1.-night,1.55));
 }
}`;
