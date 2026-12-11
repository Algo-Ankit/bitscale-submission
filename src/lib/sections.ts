export function activeSection(tops: number[], line: number, atBottom = false): number {
  if (atBottom) return tops.length - 1;
  const passed = tops.findLastIndex((top) => top <= line);
  return Math.max(0, passed);
}
