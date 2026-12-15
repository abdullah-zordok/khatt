declare module "fontkit" {
  export function create(data: Uint8Array): {
    familyName: string;
    characterSet: number[];
    variationAxes: { wght?: { min: number; max: number } };
    "OS/2": { usWeightClass: number };
    hasGlyphForCodePoint: (cp: number) => boolean;
  };
}
