import { paperLight } from "./paper-light";

export const vertex = `
varying vec2 uvScreen;
void main() {
  uvScreen=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

export const composite = `
varying vec2 uvScreen;
uniform sampler2D background, nightParticles, optics;
uniform vec2 size, marginEdges;
uniform float night, dawn;
${paperLight}

// First light spreads from a low eastern bank of cirrus. The upper sky
// stays blue while the thin warm rim rises and dissolves into skylight.
// Direct light only reaches the window after the stars have washed out.
vec3 sunrise(vec3 sheet, vec3 stars, float cirrus, float local) {
  float day=1.-local;
  float east=(uvScreen.x-.79)*clamp(size.x/size.y,.88,1.55);
  float height=uvScreen.y+.03-.34*smoothstep(.08,.74,1.-night);
  float distance2=east*east;
  float horizon=exp(-2.9*distance2-11.*height*height);
  float rim=exp(-6.4*distance2-82.*height*height);
  float low=1.-smoothstep(.05,.84,uvScreen.y);
  float lift=smoothstep(.0,.41,day);
  float glow=smoothstep(.035,.38,day)*(1.-smoothstep(.39,.78,day));
  vec3 blueHour=mix(vec3(.099,.195,.332),vec3(.244,.312,.448),low);
  vec3 air=mix(stars,blueHour,lift);
  air+=max(stars-vec3(.055,.077,.132),0.)*lift*(1.-smoothstep(.14,.39,day))*.56;
  vec3 pearl=mix(vec3(.354,.514,.691),vec3(.712,.63,.66),low);
  air=mix(air,pearl,smoothstep(.265,.574,day));
  air+=glow*(horizon*vec3(.214,.112,.031)+rim*vec3(.149,.127,.069)
       +cirrus*mix(vec3(-.022,-.018,-.018),vec3(.118,.085,.055),horizon));
  vec3 pale=mix(vec3(.731,.85,.947),vec3(.995,.928,.862),low);
  float sun=smoothstep(.48,.87,day);
  vec3 windowLight=(sheet-paper)*vec3(.83,.95,1.06);
  air=mix(air,pale+sun*windowLight,smoothstep(.456,.796,day));
  air+=sun*(1.-smoothstep(.76,.97,day))*texture2D(optics,uvScreen).g*vec3(.141,.073,.015);
  return mix(air,sheet,smoothstep(.725,1.,day));
}

void main(){
 if(night<=0.) {
   gl_FragColor=vec4(litPaper(uvScreen),1.);
   return;
 }
 // Dim only the brightest points behind the type. The sky itself stays
 // continuous, with no darkened rectangle at the reading column.
 // Elevation and daylight exposure are shared with the DOM ink in engine.ts.
 float wave=4.*night*(1.-night);
 float dusk=night+(uvScreen.y-.5)*.29*wave;
 vec4 haze=texture2D(background,uvScreen);
 gl_FragColor=vec4(0.,0.,0.,1.);
 // At these exposures neither branch can see stars or direct light
 // respectively. Keep the cirrus sample for both skies.
 if(night>.32) {
   vec3 sparks=texture2D(nightParticles,uvScreen).rgb;
   float x=uvScreen.x*size.x;
   float outside=max(marginEdges.x-x,x-marginEdges.y);
   float detail=mix(.16,1.,smoothstep(-100.,94.,outside));
   gl_FragColor.rgb=haze.rgb*.125+sparks*detail*smoothstep(.46,.90,dusk);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
 if(night<1.) {
   vec3 sheet=night<.68 ? litPaper(uvScreen) : paper;
   vec3 stars=gl_FragColor.rgb;
   // Evaluate both palettes only in the short overlap after a reversal.
   if(dawn>=1.) {
     gl_FragColor.rgb=sunrise(sheet,stars,haze.a,dusk);
     return;
   }
   // The last sunlight comes from the same side as the window. The
   // penumbra stays on the paper until the last direct light has gone.
   float altitude=uvScreen.y;
   float west=uvScreen.x-.14;
   float height=altitude-.18+.45*(night-.45);
   float scatter=exp(-west*west*3.1-height*height*5.4);
   float warmth=scatter*(1.-smoothstep(.18,.73,altitude));
   float blue=smoothstep(.22,1.,altitude);
   vec3 late=vec3(.985,.855,.758)
            + (sheet-paper)*vec3(.76,.98,1.17)
            + warmth*vec3(.065,.053,-.063)
            + blue*vec3(-.193,.002,.187);
   vec3 rose=vec3(.855,.638,.627)
            + warmth*vec3(.147,.064,-.137)
            + blue*vec3(-.281,.025,.198);
   vec3 violet=vec3(.449,.433,.566)
              + warmth*vec3(.167,-.030,-.035)
              + blue*vec3(-.150,.027,.061);
   // Overlapping smooth windows keep the derivative continuous. Both
   // still endpoints are exact, including when the dial reverses mid-fade.
   vec3 sky=mix(sheet,late,smoothstep(.0,.274,dusk));
   sky=mix(sky,rose,smoothstep(.176,.463,dusk));
   sky=mix(sky,violet,smoothstep(.389,.595,dusk));
   sky=mix(sky,vec3(.142,.219,.371),smoothstep(.508,.776,dusk));
   float lastLight=smoothstep(.48,.66,dusk)*(1.-smoothstep(.66,.882,dusk));
   sky+=lastLight*warmth*vec3(.252,.048,.015);
   // A low band of light catches the cloud edges, then slips below them.
   float sunset=smoothstep(.16,.42,night)*(1.-smoothstep(.61,.81,night));
   float rim=exp(-16.*west*west-85.*height*height);
   sky+=sunset*(rim*vec3(.103,.085,.026)
        +haze.a*mix(vec3(-.065,-.064,-.038),vec3(.10,.037,-.038),warmth));
   // The brighter stars become visible first. Blend the same galactic
   // field into blue hour rather than switching to a second star map.
   sky+=max(stars-vec3(.055,.077,.132),0.)*smoothstep(.484,.782,dusk)*.72;
   gl_FragColor.rgb=mix(sky,stars,smoothstep(.644,1.,dusk));
   if(dawn>0.) gl_FragColor.rgb=mix(gl_FragColor.rgb,sunrise(sheet,stars,haze.a,dusk),dawn);
 }
}`;
