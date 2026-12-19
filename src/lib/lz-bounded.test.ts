import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import { describe, expect, it } from "vitest";
import { inflateShare } from "./lz-bounded";

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$";

describe("inflateShare", () => {
  it("reads back exactly what lz-string wrote", () => {
    const random = seeded(7);
    const pieces = ["{\"plan\":", "Cubbon Park", "₹", "चाय", "☕", "\"", "\\", " ", "10:00", "a"];
    for (let run = 0; run < 300; run += 1) {
      const text = Array.from({ length: Math.floor(random() * 200) }, () => pieces[Math.floor(random() * pieces.length)]).join("");
      const encoded = compressToEncodedURIComponent(text);
      expect(inflateShare(encoded, 100_000)).toBe(decompressFromEncodedURIComponent(encoded) || null);
    }
  });

  it("never reads a broken link differently from lz-string, only refuses it", () => {
    const random = seeded(11);
    for (let run = 0; run < 500; run += 1) {
      const junk = Array.from({ length: 1 + Math.floor(random() * 60) }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join("");
      let expected: string | null;
      try {
        expected = decompressFromEncodedURIComponent(junk);
      } catch {
        expected = null;
      }
      const first = ALPHABET.indexOf(junk[0]);
      const kind = ((first >> 5) & 1) | (((first >> 4) & 1) << 1);
      const ours = inflateShare(junk, 100_000);
      if (kind === 3) expect(ours).toBeNull();
      else expect(ours).toBe(expected || null);
    }
  });

  it("treats spaces as the + signs a copied link lost", () => {
    const text = Array.from({ length: 400 }, (_, index) => `stop ${index}`).join(",");
    const encoded = compressToEncodedURIComponent(text);
    expect(encoded).toContain("+");
    expect(inflateShare(encoded.replace(/\+/g, " "), 10_000)).toBe(text);
  });

  it("stops a small link that would unpack into a huge text", () => {
    const bomb = compressToEncodedURIComponent("a".repeat(1_000_000));
    expect(bomb.length).toBeLessThan(12_000);
    const started = performance.now();
    expect(inflateShare(bomb, 50_000)).toBeNull();
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("returns nothing for an empty link", () => {
    expect(inflateShare("", 100)).toBeNull();
  });
});

describe("inflateShare with characters a share link never has", () => {
  it("refuses them", () => {
    const encoded = compressToEncodedURIComponent("hello there");
    expect(inflateShare(`${encoded.slice(0, 3)}%${encoded.slice(3)}`, 100)).toBeNull();
  });
});
