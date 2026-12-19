import { beforeEach, describe, expect, it, vi } from "vitest";

const readFile = vi.fn();
vi.mock("node:fs/promises", () => ({ readFile: (path: string) => readFile(path) }));

describe("ogFonts", () => {
  beforeEach(() => {
    vi.resetModules();
    readFile.mockReset();
  });

  it("tries the font files again after a failed read", async () => {
    readFile.mockRejectedValueOnce(new Error("missing")).mockResolvedValue(Buffer.from("font"));
    const { ogFonts } = await import("./card");
    await expect(ogFonts()).rejects.toThrow("missing");
    await expect(ogFonts()).resolves.toHaveLength(3);
  });

  it("reads the font files only once when they load", async () => {
    readFile.mockResolvedValue(Buffer.from("font"));
    const { ogFonts } = await import("./card");
    await ogFonts();
    await ogFonts();
    expect(readFile).toHaveBeenCalledTimes(3);
  });
});
