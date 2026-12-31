// Include the 118% crop on large screens. Preload and image must agree.
export const portraitSizes = "(min-width: 1921px) 210px, (min-width: 900px) 168px, 144px";
export const portraitWidths = [144, 288, 432];
export const portraitSrcset = [
  ...portraitWidths.map(width => `/images/lx-portrait-${width}.webp ${width}w`),
  "/images/lx-portrait.webp 873w",
].join(", ");
