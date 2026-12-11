import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeFetch } from "./fake-fetch";
import { clearPhotoCache, placePhoto, placePhotos, type PhotoPlace } from "./photos";

const FILE_PATH = "https://commons.wikimedia.org/wiki/Special:FilePath/";

const cubbon: PhotoPlace = {
  name: "Cubbon Park",
  lat: 12.9763,
  lon: 77.5929,
  category: "park",
  details: {},
};

const rootsCafe: PhotoPlace = {
  name: "Roots",
  lat: 28.4682,
  lon: 77.0671,
  category: "cafe",
  address: "Leisure Valley Park, Sector 29",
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
  it("uses verified OSM image, File:, Wikidata P18, and Wikipedia pageimages tags", async () => {
    const { fetchFn, urls } = fakeFetch(
      {
        claims: { P18: [{ mainsnak: { datavalue: { value: "Bandstand.JPG" } } }] },
      },
      {
        query: {
          pages: {
            "42": {
              pageimage: "Cubbon_Lawn.jpg",
              thumbnail: { source: "https://upload.wikimedia.org/640px-Cubbon_Lawn.jpg" },
            },
          },
        },
      },
    );

    const photos = await placePhotos(
      {
        ...cubbon,
        details: {
          image: "https://example.com/cubbon-front.jpg",
          wikimedia_commons: "File:Cubbon Park.jpg",
          wikidata: "Q123",
          wikipedia: "en:Cubbon Park",
        },
      },
      fetchFn,
    );

    expect(photos).toEqual([
      "https://example.com/cubbon-front.jpg",
      `${FILE_PATH}Cubbon%20Park.jpg?width=640`,
      `${FILE_PATH}Bandstand.JPG?width=640`,
      "https://upload.wikimedia.org/640px-Cubbon_Lawn.jpg",
    ]);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain("entity=Q123");
    expect(urls[1]).toContain("en.wikipedia.org/w/api.php");
    expect(urls[1]).toContain("prop=pageimages");
    expect(urls[1]).toContain("pithumbsize=640");
  });

  it("converts File: and Wikimedia Commons page URLs in details.image", async () => {
    const { fetchFn, urls } = fakeFetch({ query: { pages: {} } });

    const photos = await placePhotos(
      {
        ...rootsCafe,
        details: { image: "https://commons.wikimedia.org/wiki/File:Roots_Cafe_Patio.jpg" },
      },
      fetchFn,
    );

    expect(photos).toEqual([`${FILE_PATH}Roots_Cafe_Patio.jpg?width=640`]);
    expect(urls).toHaveLength(1);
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

  it("rejects unrelated nearby landmarks like Kingdom of Dreams for Roots Cafe", async () => {
    const { fetchFn } = fakeFetch({
      query: {
        pages: {
          "1": {
            title: "File:Kingdom_of_Dreams_Gurgaon.jpg",
            coordinates: [{ lat: 28.4683, lon: 77.0686 }], // ~150m away
            imageinfo: [{ url: "https://upload.wikimedia.org/Kingdom_of_Dreams_Gurgaon.jpg", thumburl: "https://upload.wikimedia.org/640px-Kingdom_of_Dreams_Gurgaon.jpg" }],
          },
          "2": {
            title: "File:Leisure_Valley_Park_Entrance.jpg",
            coordinates: [{ lat: 28.4682, lon: 77.0672 }], // ~10m away, still wrong venue
            imageinfo: [{ url: "https://upload.wikimedia.org/Leisure_Valley_Park_Entrance.jpg", thumburl: "https://upload.wikimedia.org/640px-Leisure_Valley_Park_Entrance.jpg" }],
          },
          "3": {
            title: "File:Tree_roots_in_park.jpg",
            coordinates: [{ lat: 28.4695, lon: 77.0671 }], // ~145m away, single-word name without cafe/leisure cue
            imageinfo: [{ url: "https://upload.wikimedia.org/Tree_roots_in_park.jpg", thumburl: "https://upload.wikimedia.org/640px-Tree_roots_in_park.jpg" }],
          },
        },
      },
    });

    expect(await placePhotos(rootsCafe, fetchFn)).toEqual([]);
  });

  it("accepts strictly name-verified geosearch photos for single-word names only with category/area cue or within 60m", async () => {
    const { fetchFn } = fakeFetch({
      query: {
        pages: {
          "1": {
            title: "File:Roots_Cafe_Gurgaon.jpg",
            coordinates: [{ lat: 28.4692, lon: 77.0671 }], // ~110m, has category cue "cafe"
            imageinfo: [{ url: "https://upload.wikimedia.org/Roots_Cafe_Gurgaon.jpg", thumburl: "https://upload.wikimedia.org/640px-Roots_Cafe_Gurgaon.jpg" }],
          },
          "2": {
            title: "File:Roots_Seating.jpg",
            coordinates: [{ lat: 28.4684, lon: 77.0672 }], // ~24m (<= 60m)
            imageinfo: [{ url: "https://upload.wikimedia.org/Roots_Seating.jpg", thumburl: "https://upload.wikimedia.org/640px-Roots_Seating.jpg" }],
          },
          "3": {
            title: "File:Kingdom_of_Dreams.jpg",
            coordinates: [{ lat: 28.4682, lon: 77.0672 }],
            imageinfo: [{ url: "https://upload.wikimedia.org/Kingdom_of_Dreams.jpg", thumburl: "https://upload.wikimedia.org/640px-Kingdom_of_Dreams.jpg" }],
          },
        },
      },
    });

    expect(await placePhotos(rootsCafe, fetchFn)).toEqual([
      "https://upload.wikimedia.org/640px-Roots_Cafe_Gurgaon.jpg",
      "https://upload.wikimedia.org/640px-Roots_Seating.jpg",
    ]);
  });

  it("filters extensions, deduplicates, and caps name-verified fallback photos at 4", async () => {
    const { fetchFn, urls } = fakeFetch({
      query: {
        pages: {
          "1": {
            title: "File:Cubbon_Park.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park.jpg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park.jpg" }],
          },
          "2": {
            title: "File:Cubbon_Park_Map.svg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Map.svg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park_Map.svg.png" }],
          },
          "3": {
            title: "File:Cubbon_Park_Audio.ogg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Audio.ogg" }],
          },
          "4": {
            title: "File:Vidhana_Soudha.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Vidhana_Soudha.jpg", thumburl: "https://upload.wikimedia.org/640px-Vidhana_Soudha.jpg" }],
          },
          "5": {
            title: "File:Cubbon_Park_Fountain.jpeg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Fountain.jpeg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park_Fountain.jpeg" }],
          },
          "6": {
            title: "File:Cubbon_Park_Pavilion.webp",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Pavilion.webp", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park_Pavilion.webp" }],
          },
          "7": {
            title: "File:Cubbon_Park_Library.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Library.jpg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park_Library.jpg" }],
          },
          "8": {
            title: "File:Cubbon_Park_Extra.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Extra.jpg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park_Extra.jpg" }],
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
      "https://upload.wikimedia.org/640px-Cubbon_Park_Fountain.jpeg",
      "https://upload.wikimedia.org/640px-Cubbon_Park_Pavilion.webp",
      "https://upload.wikimedia.org/640px-Cubbon_Park_Library.jpg",
    ]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("generator=geosearch");
    expect(urls[0]).toContain("prop=imageinfo%7Ccoordinates");
  });

  it("skips geosearch completely for generic venue names with no distinctive words", async () => {
    const { fetchFn, urls } = fakeFetch();

    const photos = await placePhotos({ name: "The Coffee Shop", lat: 12.97, lon: 77.59, details: {} }, fetchFn);

    expect(photos).toEqual([]);
    expect(urls).toHaveLength(0);
  });

  it("never throws when APIs fail and returns whatever photos were collected", async () => {
    const { fetchFn } = fakeFetch(503, 503);

    const photos = await placePhotos(
      { ...cubbon, details: { wikimedia_commons: "File:Cubbon Park.jpg", wikidata: "Q123" } },
      fetchFn,
    );

    expect(photos).toEqual([`${FILE_PATH}Cubbon%20Park.jpg?width=640`]);

    const { fetchFn: allFail } = fakeFetch(503, 503, 503, 503);
    expect(
      await placePhotos(
        { ...cubbon, details: { wikimedia_commons: "Category:Cubbon", wikidata: "Q123", wikipedia: "en:Cubbon Park" } },
        allFail,
      ),
    ).toEqual([]);
  });

  it("caches results when using the default fetch and skips cache for custom fetchFn", async () => {
    const { fetchFn: globalMock, urls: globalUrls } = fakeFetch({
      query: {
        pages: {
          "1": {
            title: "File:Cubbon_Park_Bench.jpg",
            imageinfo: [{ url: "https://upload.wikimedia.org/Cubbon_Park_Bench.jpg", thumburl: "https://upload.wikimedia.org/640px-Cubbon_Park_Bench.jpg" }],
          },
        },
      },
    });
    vi.stubGlobal("fetch", globalMock);

    const first = await placePhotos(cubbon);
    const second = await placePhotos(cubbon);

    expect(first).toEqual(["https://upload.wikimedia.org/640px-Cubbon_Park_Bench.jpg"]);
    expect(second).toEqual(first);
    expect(globalUrls).toHaveLength(1);

    const { fetchFn: customMock, urls: customUrls } = fakeFetch({ query: { pages: {} } });
    expect(await placePhotos(cubbon, customMock)).toEqual([]);
    expect(customUrls).toHaveLength(1);
  });
});
