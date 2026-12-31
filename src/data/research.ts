type Illustration = {
  src: string;
  width: number;
  height: number;
  caption?: string;
} & (
  | { kind: "image"; alt: string }
  | { kind: "video"; label: string; poster: string; captions?: string }
);

// Optional illustrations appear in source order below the research paragraph.
export const researchMedia: Illustration[] = [];
