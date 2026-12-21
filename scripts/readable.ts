import type { Theme } from "./entries.ts";

const PAIRS: [string, string, number][] = [
  ["text", "background", 4.5],
  ["text", "selection", 3.8],
  ["textSecondary", "background", 3.6],
  ["textSecondary", "selection", 3],
  ["accent", "background", 3],
  ["danger", "background", 3],
];

export function hardToRead({ colors = {} }: Theme): string[] {
  return PAIRS.flatMap(([ink, paper, least]) => {
    const [a, b] = [light(colors[ink]), light(colors[paper])];
    if (a === null || b === null) return [];
    const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (contrast >= least) return [];
    return [`"${ink}" is hard to read on "${paper}": its contrast is ${contrast.toFixed(1)}, and it needs ${least}.`];
  });
}

function light(color: string | undefined): number | null {
  if (!color || !/^#([\da-f]{3}|[\da-f]{6})$/i.test(color)) return null;
  const digits = color.length === 4 ? [...color.slice(1)].map((d) => d + d).join("") : color.slice(1);
  const [r, g, b] = [0, 2, 4].map((at) => {
    const part = parseInt(digits.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
