import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { clearPhotoCache, placePhoto, placePhotos, type PhotoPlace } from "./photos";

const FILE_PATH = "https://commons.wikimedia.org/wiki/Special:FilePath/";

const cubbon: PhotoPlace = {
  name: "Cubbon Park",
  lat: 12.9763,
  lon: 77.5929,
  details: {},
};

afterEach(() => {
  vi.unstubAllGlobals();
  clearPhotoCache();
});

describe("placePhoto", () => {
  it("uses the Commons file OpenStreetMap links to", async () => {
    const { fetchFn } = fakeFetch();

    expect(await placePhoto({ wikimedia_commons: "File:Cubbon Park.jpg" }, fetchFn)).toBe(`${FILE_PATH}Cubbon%20Park.jpg?width=640`);
  });

  it("looks up the Wikidata image when only a Wikidata id is tagged", async () => {
    const { fetchFn, urls } = fakeFetch({
      claims: { P18: [{ mainsnak: { datavalue: { value: "British Museum from NE 2 (cropped).JPG" } } }] },
    });

    expect(await placePhoto({ wikidata: "Q6373" }, fetchFn)).toBe(
      `${FILE_PATH}British%20Museum%20from%20NE%202%20(cropped).JPG?width=640`,
    );
    expect(urls[0]).toContain("entity=Q6373");
  });

  it("has no photo when nothing is tagged or Wikidata has no image", async () => {
    const { fetchFn } = fakeFetch({ claims: {} });

    expect(await placePhoto({}, fetchFn)).toBeUndefined();
    expect(await placePhoto({ wikidata: "Q1" }, fetchFn)).toBeUndefined();
  });
});

describe("placePhotos", () => {
  it("combines File: and Wikidata P18 and skips geosearch once 2 photos are found", async () => {
    const { fetchFn, urls } = fakeFetch({
      claims: { P18: [{ mainsnak: { datavalue: { value: "Bandstand.JPG" } } }] },
    });

    const photos = await placePhotos(
      { ...cubbon, details: { wikimedia_commons: "File:Cubbon Park.jpg", wikidata: "Q123" } },
      fetchFn,
    );

    expect(photos).toEqual([
      `${FILE_PATH}Cubbon%20Park.jpg?width=640`,
      `${FILE_PATH}Bandstand.JPG?width=640`,
    ]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("entity=Q123");
  });

  it("queries Commons categorymembers for Category: tags and filters out non-photo files", async () => {
    const { fetchFn, urls } = fakeFetch({
      query: {
        categorymembers: [
          { title: "File:Park_Gate.jpg" },
          { title: "File:Park_Map.svg" },
          { title: "File:Park_Walk.png" },
          { title: "File:Park_Guide.pdf" },
        ],
      },
    });

    const photos = await placePhotos(
      { ...cubbon, details: { wikimedia_commons: "Category:Cubbon Park" } },
      fetchFn,
    );

    expect(photos).toEqual([
      `${FILE_PATH}Park_Gate.jpg?width=640`,
      `${FILE_PATH}Park_Walk.png?width=640`,
    ]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("list=categorymembers");
    expect(urls[0]).toContain("cmtitle=Category%3ACubbon+Park");
    expect(urls[0]).toContain("cmlimit=4");
  });

  it("falls back to Commons geosearch when fewer than 2 photos are found, filtering extensions and deduplicating up to 4", async () => {
    const { fetchFn, urls } = fakeFetch({
      query: {
        pages: {
          "1": {
            title: "File:Cubbon_Park.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park.jpg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park.jpg" }],
          },
          "2": {
            title: "File:Map.svg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Map.svg", thumburl: "https://upload.wikimedia.org/640px-Map.svg.png" }],
          },
          "3": {
            title: "File:Audio.ogg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Audio.ogg" }],
          },
          "4": {
            title: "File:Clip.webm",
            imageinfo: [{ url: "https://upload.wikimedia.org/Clip.webm" }],
          },
          "5": {
            title: "File:Scan.tif",
            imageinfo: [{ url: "https://upload.wikimedia.org/Scan.tif" }],
          },
          "6": {
            title: "File:Fountain.jpeg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Fountain.jpeg", thumburl: "https://upload.wikimedia.org/640px-Fountain.jpeg" }],
          },
          "7": {
            title: "File:Pavilion.webp",
            imageinfo: [{ url: "https://upload.wikimedia.org/Pavilion.webp", thumburl: "https://upload.wikimedia.org/640px-Pavilion.webp" }],
          },
          "8": {
            title: "File:Library.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Library.jpg", thumburl: "https://upload.wikimedia.org/640px-Library.jpg" }],
          },
          "9": {
            title: "File:Extra.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Extra.jpg", thumburl: "https://upload.wikimedia.org/640px-Extra.jpg" }],
          },
        },
      },
    });

    const photos = await placePhotos(
      { ...cubbon, details: { wikimedia_commons: "File:Cubbon Park.jpg" } },
      fetchFn,
    );

    expect(photos).toEqual([
      `${FILE_PATH}Cubbon%20Park.jpg?width=640`,
      "https://upload.wikimedia.org/640px-Fountain.jpeg",
      "https://upload.wikimedia.org/640px-Pavilion.webp",
      "https://upload.wikimedia.org/640px-Library.jpg",
    ]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("generator=geosearch");
    expect(urls[0]).toContain("ggsradius=200");
    expect(urls[0]).toContain("iiurlwidth=640");
  });

  it("never throws when APIs fail and returns whatever photos were collected", async () => {
    const { fetchFn } = fakeFetch(503, 503);

    const photos = await placePhotos(
      { ...cubbon, details: { wikimedia_commons: "File:Cubbon Park.jpg", wikidata: "Q123" } },
      fetchFn,
    );

    expect(photos).toEqual([`${FILE_PATH}Cubbon%20Park.jpg?width=640`]);

    const { fetchFn: allFail } = fakeFetch(503, 503, 503);
    expect(
      await placePhotos({ ...cubbon, details: { wikimedia_commons: "Category:Cubbon", wikidata: "Q123" } }, allFail),
    ).toEqual([]);
  });

  it("caches results when using the default fetch and skips cache for custom fetchFn", async () => {
    const { fetchFn: globalMock, urls: globalUrls } = fakeFetch({
      query: {
        pages: {
          "1": {
            title: "File:Bench.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Bench.jpg", thumburl: "https://upload.wikimedia.org/640px-Bench.jpg" }],
          },
        },
      },
    });
    vi.stubGlobal("fetch", globalMock);

    const first = await placePhotos(cubbon);
    const second = await placePhotos(cubbon);

    expect(first).toEqual(["https://upload.wikimedia.org/640px-Bench.jpg"]);
    expect(second).toEqual(first);
    expect(globalUrls).toHaveLength(1);

    const { fetchFn: customMock, urls: customUrls } = fakeFetch({ query: { pages: {} } });
    expect(await placePhotos(cubbon, customMock)).toEqual([]);
    expect(customUrls).toHaveLength(1);
  });
});
