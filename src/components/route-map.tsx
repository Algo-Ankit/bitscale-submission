"use client";

import "leaflet/dist/leaflet.css";
import "./route-map.css";
import { useEffect, useId, useRef } from "react";
import { placePhotos } from "@/lib/data/photos";
import type { Leg, Route } from "@/lib/data/route";
import type { Place, Plan } from "@/lib/domain";
import { inkArrivalMs, routeFractions } from "@/lib/ink-timing";
import { spreadPins } from "@/lib/pin-spread";

type Leaflet = typeof import("leaflet");

export interface MapStop {
  stop: Plan["stops"][number];
  place: Place;
  /** The stop's times as people read them where the plan happens, e.g. "4:00 to 5:00 PM". */
  when?: string;
}

interface NextStop {
  leg: Leg;
  number: number;
}

const PIN_SIZE: [number, number] = [30, 30];

/** Must match route-map.css: the ink route starts after the card settles and draws over this long. */
const ROUTE_START_MS = 400;
const ROUTE_DRAW_MS = 1800;

const ESRI_TOPO_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";
const OSM_FALLBACK_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const FOOD_CATEGORIES = new Set([
  "cafe",
  "restaurant",
  "bakery",
  "fast_food",
  "bar",
  "pub",
  "ice_cream",
  "tea",
  "coffee",
  "food_court",
  "biergarten",
  "confectionery",
  "pastry",
]);

const DIET_VEGETARIAN: Record<string, string> = {
  only: "Vegetarian only",
  yes: "Vegetarian options",
};

const DIET_VEGAN: Record<string, string> = {
  only: "Vegan only",
  yes: "Vegan options",
};

const WHEELCHAIR: Record<string, string> = {
  yes: "Wheelchair accessible",
  limited: "Limited wheelchair access",
};

const photoCache = new Map<string, Promise<string[]>>();

function loadPlacePhotos(place: Place): Promise<string[]> {
  const key = place.id || `${place.name}|${place.lat}|${place.lon}`;
  const cached = photoCache.get(key);
  if (cached) return cached;
  const pending = placePhotos(place).catch(() => []);
  photoCache.set(key, pending);
  return pending;
}

/** Each pin drops as the ink route reaches it. */
const pinHtml = (label: number, delayMs: number, offset = { dx: 0, dy: 0 }, settled = false) => {
  const dx = Math.round(offset.dx) || 0;
  const dy = Math.round(offset.dy) || 0;
  const pin = `<div class="map-pin${settled ? " is-settled" : ""}" style="--delay: ${Math.round(delayMs) || 0}ms; translate: ${dx}px ${dy}px" aria-hidden="true">${label}</div>`;
  // A pin nudged off a close neighbour keeps a small ink dot on its true spot.
  return offset.dx || offset.dy ? `<span class="map-pin-spot" aria-hidden="true"></span>${pin}` : pin;
};

/** Pins closer than this many pixels are fanned apart so they never touch. */
const PIN_GAP_PX = 36;

export function walkText(leg: Leg) {
  return `${leg.minutes} min walk · ${leg.km} km`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function safeHttpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function googleMapsUrl(place: Place, city?: string): string {
  const name = place.name.trim();
  const address = place.address?.trim();
  const trimmedCity = city?.trim();
  const parts = [name];
  if (address && address.toLowerCase() !== name.toLowerCase()) parts.push(address);
  if (trimmedCity && !parts.some((part) => part.toLowerCase().includes(trimmedCity.toLowerCase()))) {
    parts.push(trimmedCity);
  }
  const query = parts.length > 1 ? parts.join(", ") : `${name} ${place.lat},${place.lon}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function isFoodVenue(place: Place): boolean {
  return FOOD_CATEGORIES.has(place.category.toLowerCase()) || Boolean(place.details.cuisine);
}

function placeSubtitle(place: Place): string {
  const parts = [place.name, place.category.replaceAll("_", " ")];
  const address = place.address?.trim();
  if (address && address.toLowerCase() !== place.name.trim().toLowerCase()) parts.push(address);
  return parts.join(" · ");
}

function venueFacts(details: Record<string, string>): string[] {
  const facts: string[] = [];
  if (details.cuisine) facts.push(details.cuisine.replaceAll(";", ", ").replaceAll("_", " "));
  if (details.opening_hours) facts.push(`Hours: ${details.opening_hours}`);
  const vegetarian = DIET_VEGETARIAN[details["diet:vegetarian"]?.toLowerCase() ?? ""];
  if (vegetarian) facts.push(vegetarian);
  const vegan = DIET_VEGAN[details["diet:vegan"]?.toLowerCase() ?? ""];
  if (vegan) facts.push(vegan);
  const wheelchair = WHEELCHAIR[details.wheelchair?.toLowerCase() ?? ""];
  if (wheelchair) facts.push(wheelchair);
  return facts;
}

function formatAmount(amount: number, approximate = false): string {
  if (amount === 0) return "Free";
  return approximate ? `~${amount}` : String(amount);
}

function buildMediaBlock(
  L: Leaflet,
  place: Place,
  city: string | undefined,
  isDisposed: () => boolean,
  onLayoutChange: () => void,
): { gallery: HTMLElement; fallback: HTMLElement } {
  const gallery = el("div", "pin-gallery");
  const shimmer = el("div", "pin-gallery-shimmer");
  shimmer.setAttribute("aria-hidden", "true");

  const img = el("img", "pin-gallery-img");
  img.alt = place.name;
  img.decoding = "async";
  img.hidden = true;

  const prevBtn = el("button", "pin-gallery-nav pin-gallery-nav--prev", "‹");
  prevBtn.type = "button";
  prevBtn.setAttribute("aria-label", "Previous photo");
  prevBtn.hidden = true;

  const nextBtn = el("button", "pin-gallery-nav pin-gallery-nav--next", "›");
  nextBtn.type = "button";
  nextBtn.setAttribute("aria-label", "Next photo");
  nextBtn.hidden = true;

  const counter = el("span", "pin-gallery-counter");
  counter.setAttribute("aria-live", "polite");
  counter.hidden = true;

  const fallback = el("div", "pin-photo-fallback");
  fallback.hidden = true;
  const categoryBadge = el("span", "pin-category-badge", place.category.replaceAll("_", " "));
  const photosLink = el("a", "pin-photos-link", "See photos on Google Maps ↗");
  photosLink.href = googleMapsUrl(place, city);
  photosLink.target = "_blank";
  photosLink.rel = "noopener noreferrer";
  L.DomEvent.disableClickPropagation(photosLink);
  fallback.append(categoryBadge, photosLink);

  L.DomEvent.disableClickPropagation(prevBtn);
  L.DomEvent.disableClickPropagation(nextBtn);

  let photos: string[] = [];
  let index = 0;

  const renderPhoto = () => {
    if (photos.length === 0) {
      gallery.hidden = true;
      shimmer.hidden = true;
      fallback.hidden = false;
      onLayoutChange();
      return;
    }
    const multi = photos.length > 1;
    fallback.hidden = true;
    img.alt = multi ? `${place.name} (photo ${index + 1} of ${photos.length})` : place.name;
    img.src = photos[index];
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    counter.hidden = !multi;
    counter.textContent = `${index + 1} / ${photos.length}`;
  };

  img.onload = () => {
    if (isDisposed()) return;
    shimmer.hidden = true;
    img.hidden = false;
    onLayoutChange();
  };

  img.onerror = () => {
    if (isDisposed()) return;
    photos.splice(index, 1);
    if (photos.length === 0) {
      renderPhoto();
      return;
    }
    index = index % photos.length;
    renderPhoto();
  };

  const stepPhoto = (delta: number) => (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    L.DomEvent.stopPropagation(event);
    if (photos.length < 2) return;
    index = (index + delta + photos.length) % photos.length;
    renderPhoto();
  };

  prevBtn.addEventListener("click", stepPhoto(-1));
  nextBtn.addEventListener("click", stepPhoto(1));

  gallery.append(shimmer, img, prevBtn, nextBtn, counter);

  loadPlacePhotos(place).then((urls) => {
    if (isDisposed()) return;
    photos = [...urls];
    index = 0;
    renderPhoto();
  });

  return { gallery, fallback };
}

function buildInfoPanel(
  L: Leaflet,
  { stop, place, when }: MapStop,
  number: number,
  next: NextStop | undefined,
  city: string | undefined,
  isDisposed: () => boolean,
  onLayoutChange: () => void,
): HTMLElement {
  const panel = el("div", "pin-panel");
  panel.setAttribute("role", "tabpanel");
  L.DomEvent.disableScrollPropagation(panel);

  const { gallery, fallback } = buildMediaBlock(L, place, city, isDisposed, onLayoutChange);
  const timeChip = el("span", "pin-time-chip", when ?? `${stop.start} to ${stop.end}`);
  const title = el("p", "pin-card-title", `${number}. ${stop.title}`);
  const subtitle = el("p", "pin-card-place", placeSubtitle(place));

  panel.append(gallery, fallback, timeChip, title, subtitle);

  const famousFor = stop.famous_for?.trim();
  if (famousFor) {
    const blurb = el("p", "pin-famous");
    const label = el("span", "pin-famous-label", "Known for:");
    blurb.append(label, document.createTextNode(famousFor));
    panel.append(blurb);
  }

  if (next) {
    panel.append(el("p", "pin-card-walk", `${walkText(next.leg)} to stop ${next.number}`));
  }

  return panel;
}

function buildMenuPanel(L: Leaflet, { stop, place }: MapStop, city: string | undefined): HTMLElement {
  const panel = el("div", "pin-panel");
  panel.setAttribute("role", "tabpanel");
  panel.hidden = true;
  L.DomEvent.disableScrollPropagation(panel);

  const mustTry = (stop.must_try ?? []).map((item) => item.trim()).filter(Boolean);
  if (mustTry.length > 0) {
    const trySection = el("section", "pin-section");
    trySection.append(el("p", "pin-section-label", "What to try"));
    const chips = el("ul", "pin-chips");
    for (const item of mustTry) {
      chips.append(el("li", "pin-chip", item));
    }
    trySection.append(chips);
    panel.append(trySection);
  }

  const costSection = el("section", "pin-section");
  costSection.append(el("p", "pin-section-label", "Estimated cost"));
  const receipt = el("div", "pin-receipt");
  const breakdown = stop.cost_breakdown ?? [];
  if (breakdown.length > 0) {
    const list = el("ul", "pin-receipt-list");
    for (const entry of breakdown) {
      const row = el("li", "pin-receipt-row");
      row.append(
        el("span", "pin-receipt-item", entry.item),
        el("span", "pin-receipt-amount", formatAmount(entry.amount)),
      );
      list.append(row);
    }
    receipt.append(list);
  }

  const totalRow = el(
    "div",
    breakdown.length > 0 ? "pin-receipt-total" : "pin-receipt-total pin-receipt-total--solo",
  );
  totalRow.append(
    el("span", undefined, breakdown.length > 0 ? "Total" : "Estimated spend"),
    el("span", "pin-receipt-amount", formatAmount(stop.estimated_cost, true)),
  );
  receipt.append(totalRow);
  costSection.append(receipt);
  panel.append(costSection);

  const facts = venueFacts(place.details);
  if (facts.length > 0) {
    const factsSection = el("section", "pin-section");
    factsSection.append(el("p", "pin-section-label", "Venue details"));
    const list = el("ul", "pin-facts");
    for (const fact of facts) {
      list.append(el("li", "pin-fact", fact));
    }
    factsSection.append(list);
    panel.append(factsSection);
  }

  const links = el("div", "pin-links");
  const venueUrl = safeHttpUrl(place.details["website:menu"] || place.details.menu || place.details.website);
  if (venueUrl) {
    const venueLink = el("a", "pin-link", "View venue menu / site ↗");
    venueLink.href = venueUrl;
    venueLink.target = "_blank";
    venueLink.rel = "noopener noreferrer";
    L.DomEvent.disableClickPropagation(venueLink);
    links.append(venueLink);
  }

  const mapsLabel = isFoodVenue(place) ? "See menu & reviews on Google Maps ↗" : "View on Google Maps ↗";
  const mapsLink = el("a", "pin-link", mapsLabel);
  mapsLink.href = googleMapsUrl(place, city);
  mapsLink.target = "_blank";
  mapsLink.rel = "noopener noreferrer";
  L.DomEvent.disableClickPropagation(mapsLink);
  links.append(mapsLink);

  panel.append(links);
  return panel;
}

function buildPopupCard(
  L: Leaflet,
  mapStop: MapStop,
  number: number,
  next: NextStop | undefined,
  city: string | undefined,
  idPrefix: string,
  isDisposed: () => boolean,
  onLayoutChange: () => void,
): HTMLElement {
  const card = el("div", "pin-card");
  L.DomEvent.disableClickPropagation(card);
  L.DomEvent.disableScrollPropagation(card);

  const tabList = el("div", "pin-tabs");
  tabList.setAttribute("role", "tablist");
  tabList.setAttribute("aria-label", "Stop details");

  const infoTabId = `${idPrefix}-stop-${number}-info-tab`;
  const infoPanelId = `${idPrefix}-stop-${number}-info-panel`;
  const menuTabId = `${idPrefix}-stop-${number}-menu-tab`;
  const menuPanelId = `${idPrefix}-stop-${number}-menu-panel`;

  const infoTab = el("button", "pin-tab", "Photos & Info");
  infoTab.type = "button";
  infoTab.id = infoTabId;
  infoTab.setAttribute("role", "tab");
  infoTab.setAttribute("aria-selected", "true");
  infoTab.setAttribute("aria-controls", infoPanelId);

  const hasMustTry = (mapStop.stop.must_try ?? []).some((item) => item.trim().length > 0);
  const secondTabLabel = isFoodVenue(mapStop.place) || hasMustTry ? "Menu & Costs" : "Info & Costs";
  const menuTab = el("button", "pin-tab", secondTabLabel);
  menuTab.type = "button";
  menuTab.id = menuTabId;
  menuTab.setAttribute("role", "tab");
  menuTab.setAttribute("aria-selected", "false");
  menuTab.setAttribute("aria-controls", menuPanelId);

  L.DomEvent.disableClickPropagation(infoTab);
  L.DomEvent.disableClickPropagation(menuTab);

  const infoPanel = buildInfoPanel(L, mapStop, number, next, city, isDisposed, onLayoutChange);
  infoPanel.id = infoPanelId;
  infoPanel.setAttribute("aria-labelledby", infoTabId);

  const menuPanel = buildMenuPanel(L, mapStop, city);
  menuPanel.id = menuPanelId;
  menuPanel.setAttribute("aria-labelledby", menuTabId);

  const activateTab = (active: "info" | "menu") => {
    const showInfo = active === "info";
    infoTab.setAttribute("aria-selected", String(showInfo));
    menuTab.setAttribute("aria-selected", String(!showInfo));
    infoTab.tabIndex = showInfo ? 0 : -1;
    menuTab.tabIndex = showInfo ? -1 : 0;
    infoPanel.hidden = !showInfo;
    menuPanel.hidden = showInfo;
    onLayoutChange();
  };

  infoTab.tabIndex = 0;
  menuTab.tabIndex = -1;

  const selectTab = (active: "info" | "menu") => (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    L.DomEvent.stopPropagation(event);
    activateTab(active);
  };

  const handleTabKey = (current: "info" | "menu") => (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();
    const target = current === "info" ? "menu" : "info";
    activateTab(target);
    (target === "info" ? infoTab : menuTab).focus({ preventScroll: true });
  };

  infoTab.addEventListener("click", selectTab("info"));
  menuTab.addEventListener("click", selectTab("menu"));
  infoTab.addEventListener("keydown", handleTabKey("info"));
  menuTab.addEventListener("keydown", handleTabKey("menu"));

  tabList.append(infoTab, menuTab);
  card.append(tabList, infoPanel, menuPanel);
  return card;
}

export function RouteMap({ stops, route, city }: { stops: MapStop[]; route: Route; city?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const rawId = useId();
  const idPrefix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    let cancelled = false;
    let map: import("leaflet").Map | undefined;
    let resize: ResizeObserver | undefined;
    import("leaflet").then((L) => {
      if (cancelled || !container.current) return;
      const mapContainer = container.current;
      mapContainer.classList.remove("route-map--osm-fallback");
      map = L.map(mapContainer, { scrollWheelZoom: false });

      const primaryTiles = L.tileLayer(ESRI_TOPO_URL, {
        maxNativeZoom: 17,
        maxZoom: 19,
        attribution:
          'Tiles © <a href="https://www.esri.com/">Esri</a> — Esri, HERE, Garmin, OpenStreetMap contributors',
      }).addTo(map);

      let primaryLoaded = 0;
      let primaryErrors = 0;
      let fellBack = false;
      primaryTiles.on("tileload", () => {
        primaryLoaded += 1;
      });
      primaryTiles.on("tileerror", () => {
        primaryErrors += 1;
        if (fellBack || primaryLoaded > 0 || primaryErrors < 3 || !map || cancelled) return;
        fellBack = true;
        map.removeLayer(primaryTiles);
        mapContainer.classList.add("route-map--osm-fallback");
        L.tileLayer(OSM_FALLBACK_URL, {
          maxZoom: 19,
          referrerPolicy: "strict-origin",
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
      });

      if (route.path.length > 1) {
        const casing = L.polyline(route.path, {
          className: "route-casing",
          color: "#fff8f0",
          weight: 9,
          opacity: 0.9,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(map);
        const line = L.polyline(route.path, {
          className: "route-line",
          color: "#b84d26",
          weight: 5,
          opacity: 1,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(map);
        // pathLength=1 lets the CSS draw each line over a fixed time whatever its real length.
        // Leaflet creates the path elements only once the map has a view, so mark them on "add".
        for (const path of [casing, line]) {
          path.once("add", () => path.getElement()?.setAttribute("pathLength", "1"));
        }
      }

      // Each pin drops when the ink, drawn along the real path, reaches its stop.
      const fractions = routeFractions(
        route.path,
        stops.map(({ place }): [number, number] => [place.lat, place.lon]),
      );
      const pinIcon = (i: number, offset?: { dx: number; dy: number }, settled = false) =>
        L.divIcon({
          className: "map-pin-host",
          html: pinHtml(i + 1, inkArrivalMs(fractions[i], ROUTE_START_MS, ROUTE_DRAW_MS), offset, settled),
          iconSize: PIN_SIZE,
          iconAnchor: [15, 15],
          popupAnchor: [offset?.dx ?? 0, (offset?.dy ?? 0) - 4],
        });
      const markers: import("leaflet").Marker[] = [];

      stops.forEach((mapStop, i) => {
        const icon = pinIcon(i);
        const next = route.legs[i] && { leg: route.legs[i], number: i + 2 };
        const marker = L.marker([mapStop.place.lat, mapStop.place.lon], {
          icon,
          title: mapStop.place.name,
        });

        let card: HTMLElement | undefined;
        const refreshPopup = () => {
          if (cancelled) return;
          const popup = marker.getPopup();
          if (!popup || !popup.isOpen()) return;
          const active =
            document.activeElement instanceof HTMLElement && card?.contains(document.activeElement)
              ? document.activeElement
              : null;
          popup.update();
          active?.focus({ preventScroll: true });
        };

        marker
          .bindPopup(
            () =>
              (card ??= buildPopupCard(L, mapStop, i + 1, next, city, idPrefix, () => cancelled, refreshPopup)),
            {
              minWidth: 274,
              maxWidth: 304,
              className: "route-map-popup",
              autoPanPaddingTopLeft: L.point(24, 24),
              autoPanPaddingBottomRight: L.point(24, 24),
            },
          )
          .addTo(map!);
        markers.push(marker);
      });

      let settled = false;
      const spread = () => {
        if (!map || cancelled) return;
        const screen = markers.map((marker) => map!.latLngToContainerPoint(marker.getLatLng()));
        const offsets = spreadPins(screen, PIN_GAP_PX);
        markers.forEach((marker, i) => {
          marker.setIcon(pinIcon(i, offsets[i], settled));
          if (marker.isPopupOpen()) marker.getPopup()?.update();
        });
        settled = true;
      };

      // Read the container's real size before framing the stops, so every pin keeps its padding.
      map.invalidateSize();
      const points = stops.map(({ place }): [number, number] => [place.lat, place.lon]);
      const allPoints: [number, number][] = [...points, ...route.path];
      const leaflet = map;
      // Once the reader pans or zooms, a later reframe must not throw their view away.
      let framing = false;
      let userMoved = false;
      leaflet.on("movestart", () => {
        if (!framing) userMoved = true;
      });
      const frame = () => {
        framing = true;
        if (points.length === 1) {
          leaflet.setView(points[0], 15, { animate: false });
        } else if (allPoints.length > 1) {
          leaflet.fitBounds(L.latLngBounds(allPoints), {
            paddingTopLeft: [52, 52],
            paddingBottomRight: [52, 72],
            maxZoom: 16,
            animate: false,
          });
        }
        framing = false;
      };
      frame();
      spread();
      map.on("zoomend", spread);
      // The column can change width with the plan still on screen (the form folds or opens again).
      let width = mapContainer.clientWidth;
      resize = new ResizeObserver(() => {
        if (cancelled || mapContainer.clientWidth === width) return;
        width = mapContainer.clientWidth;
        leaflet.invalidateSize();
        if (!userMoved) frame();
      });
      resize.observe(mapContainer);
    });
    return () => {
      cancelled = true;
      resize?.disconnect();
      map?.remove();
    };
  }, [stops, route, city, idPrefix]);

  return (
    <div
      ref={container}
      className="route-map h-72 w-full overflow-clip rounded-[18px] bg-paper-2 sm:h-96"
      aria-label="Map of the stops; tap a pin for photos, menu and costs"
    />
  );
}
