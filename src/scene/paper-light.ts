// The original daytime optics operate in display space over the page's paper color.
export const paperLight = `
// Integrate the illuminated density along a shallow volume in front of the paper.
float scatteredLight(vec2 point, float sweep) {
  float transmittance = 1.0;
  float scatter = 0.0;
  for (int slice = 0; slice < 7; slice++) {
    float depth = (float(slice) + 0.5) / 7.0;
    vec2 samplePoint = point + vec2(-0.18, 0.086) * depth;
    float across = samplePoint.x + 0.67 * samplePoint.y - sweep;
    float ribbon = bell(across / (0.045 + depth * 0.118));
    ribbon += 0.34 * bell((across - 0.104) / (0.024 + depth * 0.066));
    float density = 0.60 + 0.24 * sin(samplePoint.y * 14.0 + depth * 5.1)
      * cos(samplePoint.x * 12.0 - depth * 3.5);
    float absorbed = 1.0 - exp(-density * 0.19);
    scatter += transmittance * absorbed * ribbon;
    transmittance *= 1.0 - absorbed;
  }
  return scatter;
}

vec3 environment(vec2 pixels) {
  vec2 point = pixels / size.x;
  point.x = mix(point.x, 1.0 - point.x, pageLights.y);
  float sweep = 0.83
    + 0.073 * exp(-opticsTime * 0.91) + sin(opticsTime * 0.71) * 0.009;
  float area = smoothstep(0.37, 0.86, point.x)
    * (1.0 - smoothstep(0.12, 0.86, pixels.y / size.y));
  if (area < 0.002) return paper;

  float diagonal = point.x + point.y * 0.65;
  float shade = bell((diagonal - sweep - 0.108) / 0.20);
  float volume = scatteredLight(point, sweep);
  float caustic = bell((diagonal - sweep + 0.047) / 0.018)
    + 0.36 * bell((diagonal - sweep - 0.066) / 0.024);
  vec3 color = paper - area * shade * vec3(0.072, 0.074, 0.078);

  float focusedDust = dust(pixels, 0.44);
  float softDust = dust(pixels, 0.14) + dust(pixels, 0.89);
  color = mix(color, vec3(0.59, 0.58, 0.56), focusedDust * area * 0.13);
  float radiance = area * (volume * 1.54 + caustic * 0.35 + softDust * 0.61);
  return mix(color, vec3(1.0, 0.999, 0.996), 1.0 - exp(-radiance));
}

vec3 paperSurface(vec2 pixels) {
  // Original warm and cool wash positions for each page. Fade to plain paper
  // below the first screen and as the reader scrolls into the article.
  vec2 warm = vec2(.92, 0.) + pageLights.y * vec2(-.74, 0.) + pageLights.w * vec2(-.09, .24);
  vec2 cool = vec2(.12, .28) + pageLights.y * vec2(-.08, .10)
    + pageLights.z * vec2(-.09, .13) + pageLights.w * vec2(.05, -.23);
  vec2 sheet = (pixels + vec2(0., scrollOffset)) / vec2(size.x, paperHeight);
  float warmWash = 1. - smoothstep(0., .82, length(sheet-warm));
  float coolWash = 1. - smoothstep(0., .72, length(sheet-cool));
  vec3 base = mix(paper, vec3(166.,177.,184.)/255., .09*coolWash);
  base = mix(base, vec3(185.,184.,182.)/255., .10*warmWash);

  float fade = (1. - smoothstep(.67, 1., pixels.y/paperHeight))
    * (1. - smoothstep(75., 740., scrollOffset));
  if (fade <= 0.) return base;
  vec2 point = pixels / vec2(size.x, paperHeight);
  vec3 color = environment(pixels);
  float veil = pageLights.x * bell((point.x-.14)/.26) * bell((point.y-.32)/.30);
  color = mix(color, vec3(.81,.80,.78), veil*.15);
  color = mix(color, vec3(.48,.47,.45), veil*dust(pixels,.44)*.32);
  color = mix(color, vec3(1.,.998,.992), veil*(dust(pixels,.09)+dust(pixels,.86))*.92);
  float fog = pageLights.y * bell((point.x-.12)/.30) * bell((point.y-.39)/.38);
  color = mix(color, vec3(.68,.78,.79), .21*fog);
  float light = pageLights.w * bell((point.x-.84)/.29) * bell((point.y-.40)/.32);
  color = mix(color, vec3(.85,.84,.82), .21*light);
  return mix(base, pageMargins(pixels,color,1.), .95*fade);
}
`;
