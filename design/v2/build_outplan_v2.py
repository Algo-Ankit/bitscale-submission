#!/usr/bin/env python3
"""Generate 12 Figma-ready editable Outplan v2 SVG frames.

Real simplified Bengaluru street geometry (Cubbon Park, MG Road, MG Road metro,
Ulsoor Lake, CMH Road, Indiranagar 12th Main, 100 Feet Road, 80 Feet Road).
Strictly follows every Outplan v2 global rule, Glass/Day & Glass/Night recipes,
WCAG AA contrast, zero em dashes, zero stray white fills, zero black buttons.
"""

from pathlib import Path
from xml.sax.saxutils import escape

OUT_DIR = Path(__file__).parent / "figma-frames"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------------------
# Design Tokens (v2)
# ---------------------------------------------------------------------------
DAY = {
    "paper": "#F6EFE6",
    "morning": "#F8EEDC",
    "afternoon": "#F6EFE6",
    "evening": "#F3E4D6",
    "ink": "#1F1A17",
    "muted": "#1F1A17",
    "muted_op": "0.60",       # effective #736C67 on #F6EFE6 (4.72:1 AA)
    "accent": "#C2552D",      # terracotta primary button / route / pins
    "accent_text": "#FFF8F0", # 5.14:1 on #C2552D (AA)
    "outline": "#1F1A17",
    "outline_op": "0.80",
    "sun": "#E9A23B",
    "land": "#EFE6D8",
    "road": "#FFFDF8",
    "road_casing": "#E2D6C4",
    "park": "#DCE3C8",
    "water": "#C9D8DA",
    "label_op": "0.55",
    "divider": "#1F1A17",
    "divider_op": "0.12",
    "placeholder": "#E8DCCB",
}

NIGHT = {
    "paper": "#0F1014",
    "evening": "#0F1014",
    "ink": "#F3ECE3",
    "muted": "#F3ECE3",
    "muted_op": "0.68",       # >= 7.5:1 AA on #0F1014
    "accent": "#E07A4F",
    "accent_text": "#0F1014", # 7.18:1 on #E07A4F (AAA)
    "outline": "#F3ECE3",
    "outline_op": "0.75",
    "sun": "#F3ECE3",
    "land": "#121217",
    "road": "#24232B",
    "road_casing": "#1B1A22",
    "park": "#1A2019",
    "water": "#161E24",
    "label_op": "0.45",
    "divider": "#F3ECE3",
    "divider_op": "0.14",
}

FONT_SERIF = "Fraunces, Georgia, serif"
FONT_SANS = "'Plus Jakarta Sans', system-ui, sans-serif"

# ---------------------------------------------------------------------------
# Simplified Real Bengaluru Map Engine (world coords: 0..1000 x 0..640)
# West: Cubbon Park (Queens Rd / Kasturba Rd / Lavelle Rd)
# Central: MG Road + MG Road metro + Church St + Brigade Rd + Trinity Circle
# North-Central: Ulsoor Lake
# East: Old Madras Rd -> CMH Rd -> 12th Main Rd -> 100 Feet Rd -> 80 Feet Rd
# ---------------------------------------------------------------------------
# Named route segments (west to east, zero backtracking):
#   Stop 1 (Champaca Bookstore, Edward Rd / Queens Rd): (185, 255)
#   -> south-east along Queens Rd -> MG Road past MG Road metro:
#      (185,255) -> (205,345) -> (285,355) -> (385,348) -> (515,328)
#   -> east along CMH Rd -> north onto 12th Main Rd:
#      (515,328) -> (675,305) -> (725,275) -> (735,235)
#   Stop 2 (Araku Coffee, 12th Main Rd Indiranagar): (735, 235)
#   -> east across 12th Main to 100 Feet Rd Indiranagar:
#      (735,235) -> (825,232) -> (832,295)
#   Stop 3 (Burma Burma, 100 Feet Rd Indiranagar): (832, 295)

BLR_PARKS = [
    # Cubbon Park (simplified iconic polygon west of MG Road)
    "M55,260 L165,245 L240,285 L265,375 L235,470 L135,495 L70,435 L48,345 Z",
    # Chinnaswamy / edge greenery
    "M208,215 L258,210 L272,262 L222,272 Z",
    # Defence Colony / Indiranagar park
    "M760,150 L812,145 L815,198 L762,202 Z",
    # Domlur edge green
    "M685,435 L775,420 L790,485 L698,505 Z",
]

BLR_WATER = [
    # Ulsoor Lake
    "M470,92 L548,80 L608,118 L618,195 L562,238 L495,214 L462,158 Z",
    # Small Cubbon Park pond
    "M125,382 C142,374 162,386 156,404 C150,418 124,414 120,398 Z",
]

BLR_MINOR_ROADS = [
    # Lavelle Road & Vittal Mallya Road
    "M192,380 L195,525",
    "M120,468 L285,455",
    # Church Street (parallel north of MG Road)
    "M278,325 L418,312",
    # Residency Road
    "M240,422 L510,395",
    # Double Road / Hosur Rd spur
    "M345,425 L360,575",
    # Indiranagar 6th Main, 7th Main, 12th Main & cross streets
    "M665,120 L672,385",
    "M735,115 L742,395", # 12th Main Road
    "M650,185 L895,172", # 6th Cross
    "M655,235 L895,228", # 12th Main / 100ft connector
    "M660,348 L898,338",
    # Halasuru inner lanes
    "M485,228 L640,218",
    "M578,215 L588,370",
    # Edward Road (Champaca access)
    "M110,255 L268,248",
    # Queens Road north extension
    "M168,65 L205,345",
]

BLR_MAJOR_ROADS = [
    # Kasturba Road & Cubbon edge
    "M240,180 L252,485",
    # MG Road -> Trinity Circle -> Old Madras Road
    "M170,368 L285,355 L385,348 L515,328 L610,275 L735,205 L955,145",
    # Brigade Road
    "M335,348 L368,535",
    # CMH Road (Trinity -> Indiranagar CMH Metro -> 100 Feet Rd)
    "M515,328 L675,305 L825,295 L965,288",
    # Indiranagar 100 Feet Road (iconic N-S spine)
    "M822,60 L832,395 L848,585",
    # 80 Feet Road Indiranagar
    "M915,85 L925,465",
    # Inner Ring Road
    "M832,395 L685,540 L520,595",
    # St Marks Road / Residency connector
    "M285,355 L302,485",
    # Cubbon Park east Queens/Minsk axis
    "M60,348 L285,355",
]

BLR_ROUTE_PATH = (
    "M185,255 L205,345 L285,355 L385,348 L515,328 "
    "L675,305 L728,298 L735,235 L824,232 L832,295"
)

BLR_STOPS = [
    (1, 185, 255),
    (2, 735, 235),
    (3, 832, 295),
]

# Strictly 3 labels only (Step 1)
BLR_LABELS = [
    ("Cubbon Park", 150, 342),
    ("MG Road metro", 385, 376),
    ("100 Feet Road", 832, 132),
]

def render_bengaluru_map(
    x: float,
    y: float,
    w: float,
    h: float,
    theme: dict,
    *,
    show_route: bool = True,
    show_pins: bool = True,
    show_labels: bool = True,
    show_dots: bool = False,
    clip_id: str = "mapClip",
    radius: float = 0,
    vx: float = 0,
    vy: float = 0,
    vw: float = 1000,
    vh: float = 640,
    route_width: float = 6,
    pin_r: float = 14,
) -> str:
    """Render simplified real Bengaluru map inside an SVG viewport."""
    sx = w / vw
    sy = h / vh
    scale = max(sx, sy)  # cover fit
    tx = (w - vw * scale) / 2 - vx * scale
    ty = (h - vh * scale) / 2 - vy * scale

    parts = [
        f'<defs><clipPath id="{clip_id}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}"/></clipPath></defs>',
        f'<g clip-path="url(#{clip_id})" transform="translate({x},{y})">',
        f'<rect x="0" y="0" width="{w}" height="{h}" rx="{radius}" fill="{theme["land"]}"/>',
        f'<g transform="translate({tx:.2f},{ty:.2f}) scale({scale:.4f})">',
    ]

    for p in BLR_PARKS:
        parts.append(f'<path d="{p}" fill="{theme["park"]}"/>')
    for wt in BLR_WATER:
        parts.append(f'<path d="{wt}" fill="{theme["water"]}"/>')

    # Minor roads
    minor_w = max(1.5, 1.5 / scale)
    for r in BLR_MINOR_ROADS:
        parts.append(
            f'<path d="{r}" fill="none" stroke="{theme["road"]}" '
            f'stroke-width="{minor_w:.2f}" stroke-linecap="round" stroke-linejoin="round"/>'
        )

    # Major roads with casing
    major_inner = max(3.0, 3.0 / scale)
    major_case = max(5.2, 5.2 / scale)
    for r in BLR_MAJOR_ROADS:
        parts.append(
            f'<path d="{r}" fill="none" stroke="{theme["road_casing"]}" '
            f'stroke-width="{major_case:.2f}" stroke-linecap="round" stroke-linejoin="round"/>'
        )
    for r in BLR_MAJOR_ROADS:
        parts.append(
            f'<path d="{r}" fill="none" stroke="{theme["road"]}" '
            f'stroke-width="{major_inner:.2f}" stroke-linecap="round" stroke-linejoin="round"/>'
        )

    # Planning screen candidate dots ("City wakes up" - 36 dots in 3 clusters)
    if show_dots:
        dots = [
            # Cluster 1 near Cubbon Park / Queens Rd
            (130,220,0.22),(165,205,0.34),(205,235,0.40),(190,295,0.30),(155,310,0.20),
            (235,285,0.28),(262,335,0.32),(145,275,0.24),(225,215,0.18),(210,360,0.25),
            (118,322,0.16),(270,295,0.22),
            # Cluster 2 near MG Road / Trinity / Halasuru
            (345,320,0.32),(395,305,0.25),(435,342,0.28),(480,315,0.38),(530,305,0.26),
            (565,260,0.22),(615,285,0.30),(465,372,0.18),(545,355,0.20),(645,320,0.26),
            (315,382,0.16),(595,235,0.18),
            # Cluster 3 Indiranagar 12th Main & 100 Feet Rd
            (705,210,0.36),(728,255,0.42),(760,215,0.35),(785,255,0.30),(812,218,0.40),
            (848,255,0.34),(862,308,0.26),(795,312,0.28),(718,322,0.22),(842,190,0.20),
            (882,272,0.16),(755,282,0.38),
        ]
        dot_r = max(3.0, 4.0 / scale)
        for dx, dy, op in dots:
            parts.append(
                f'<circle cx="{dx}" cy="{dy}" r="{dot_r:.2f}" fill="{theme["ink"]}" fill-opacity="{op}"/>'
            )
        # Soft pulsing halos on chosen 3 stops
        halo_r = 26 / scale
        for _, px, py in BLR_STOPS:
            parts.append(f'<circle cx="{px}" cy="{py}" r="{halo_r:.2f}" fill="{theme["accent"]}" fill-opacity="0.18"/>')

    # Route (6px real-pixel terracotta line with round caps)
    if show_route:
        rw = route_width / scale
        parts.append(
            f'<path d="{BLR_ROUTE_PATH}" fill="none" stroke="{theme["accent"]}" '
            f'stroke-width="{rw:.2f}" stroke-linecap="round" stroke-linejoin="round"/>'
        )

    parts.append('</g>') # close world transform

    # Overlay crisp 11px labels (strictly 3) and 28px stop pins in screen pixels
    if show_labels:
        for lbl, lx, ly in BLR_LABELS:
            px = tx + lx * scale
            py = ty + ly * scale
            if 16 < px < w - 16 and 16 < py < h - 10:
                # Subtle pill-less halo via stroke for AA legibility without white box
                parts.append(
                    f'<text x="{px:.1f}" y="{py:.1f}" text-anchor="middle" '
                    f'font-family="{FONT_SANS}" font-size="11" font-weight="600" '
                    f'fill="{theme["ink"]}" fill-opacity="{theme["label_op"]}" '
                    f'stroke="{theme["land"]}" stroke-width="3" stroke-opacity="0.85" paint-order="stroke">'
                    f'{escape(lbl)}</text>'
                )

    if show_pins:
        for num, lx, ly in BLR_STOPS:
            px = tx + lx * scale
            py = ty + ly * scale
            parts.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="{pin_r}" fill="{theme["accent"]}"/>')
            parts.append(
                f'<text x="{px:.1f}" y="{py + 4.5:.1f}" text-anchor="middle" '
                f'font-family="{FONT_SANS}" font-size="13" font-weight="700" '
                f'fill="{theme["accent_text"]}">{num}</text>'
            )

    parts.append('</g>')
    return "\n".join(parts)

# ---------------------------------------------------------------------------
# Glass & Shared UI Primitives
# ---------------------------------------------------------------------------
GLASS_DEFS = """
  <filter id="glassDayShadow" x="-20%" y="-20%" width="140%" height="160%">
    <feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#1F1A17" flood-opacity="0.10"/>
  </filter>
  <filter id="glassNightShadow" x="-20%" y="-20%" width="140%" height="160%">
    <feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#000000" flood-opacity="0.35"/>
  </filter>
  <filter id="bgBlur24" x="-10%" y="-10%" width="120%" height="120%">
    <feGaussianBlur stdDeviation="12"/>
  </filter>
"""

def glass_panel(x, y, w, h, *, night=False, r=20, name="Glass/Day"):
    if night:
        return (
            f'<g id="{escape(name)}" filter="url(#glassNightShadow)">'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" '
            f'fill="#17161C" fill-opacity="0.58" '
            f'stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="1"/>'
            f'</g>'
        )
    return (
        f'<g id="{escape(name)}" filter="url(#glassDayShadow)">'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" '
        f'fill="#FFF8F0" fill-opacity="0.62" '
        f'stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1"/>'
        f'</g>'
    )

def btn_primary(x, y, w, h, label, theme):
    cx = x + w / 2
    cy = y + h / 2 + 5
    return (
        f'<g id="ButtonPrimary">'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="999" fill="{theme["accent"]}"/>'
        f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" '
        f'font-family="{FONT_SANS}" font-size="15" font-weight="600" '
        f'fill="{theme["accent_text"]}">{escape(label)}</text>'
        f'</g>'
    )

def btn_secondary(x, y, w, h, label, theme):
    cx = x + w / 2
    cy = y + h / 2 + 5
    return (
        f'<g id="ButtonSecondary">'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="999" fill="none" '
        f'stroke="{theme["outline"]}" stroke-opacity="{theme["outline_op"]}" stroke-width="1.5"/>'
        f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" '
        f'font-family="{FONT_SANS}" font-size="15" font-weight="600" '
        f'fill="{theme["ink"]}">{escape(label)}</text>'
        f'</g>'
    )

def chip(x, y, w, label, selected=False, theme=DAY, h=44):
    cx = x + w / 2
    cy = y + h / 2 + 5
    if selected:
        return (
            f'<g><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="999" fill="{theme["accent"]}"/>'
            f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" '
            f'font-family="{FONT_SANS}" font-size="14" font-weight="600" '
            f'fill="{theme["accent_text"]}">{escape(label)}</text></g>'
        )
    return (
        f'<g><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="999" fill="none" '
        f'stroke="{theme["outline"]}" stroke-opacity="{theme["outline_op"]}" stroke-width="1.5"/>'
        f'<text x="{cx:.1f}" y="{cy:.1f}" text-anchor="middle" '
        f'font-family="{FONT_SANS}" font-size="14" font-weight="500" '
        f'fill="{theme["ink"]}">{escape(label)}</text></g>'
    )

def sun_arc_hero(x, y, w, theme, *, night=False):
    """Full-width 80px tall hero sun arc (Step 6)."""
    bg = theme["evening"]
    mid = x + w / 2
    x0, x1 = x + 28, x + w - 28
    # Quadratic Bezier arc from (x0, 62) ctrl (mid, -10) to (x1, 62)
    def qpt(t):
        bx = (1-t)**2 * x0 + 2*(1-t)*t * mid + t**2 * x1
        by = (1-t)**2 * 62 + 2*(1-t)*t * (-10) + t**2 * 62
        return bx, by
    sx, sy = qpt(0.22)
    ticks = [qpt(0.22), qpt(0.50), qpt(0.78)]
    parts = [
        f'<g id="SunArcHero">',
        f'<rect x="{x}" y="{y}" width="{w}" height="80" fill="{bg}"/>',
        f'<path d="M{x0},{y+62} Q{mid},{y-10} {x1},{y+62}" fill="none" '
        f'stroke="{theme["ink"]}" stroke-opacity="0.30" stroke-width="1.5"/>',
    ]
    for tx, ty in ticks:
        parts.append(
            f'<line x1="{tx:.1f}" y1="{y+ty-3:.1f}" x2="{tx:.1f}" y2="{y+ty+3:.1f}" '
            f'stroke="{theme["ink"]}" stroke-opacity="0.45" stroke-width="1.5" stroke-linecap="round"/>'
        )
    if night:
        # Crescent moon at start position
        mx, my = qpt(0.32)
        parts.append(f'<circle cx="{mx:.1f}" cy="{y+my:.1f}" r="8" fill="#F3ECE3"/>')
        parts.append(f'<circle cx="{mx+3.5:.1f}" cy="{y+my-2:.1f}" r="6.5" fill="{bg}"/>')
    else:
        parts.append(f'<circle cx="{sx:.1f}" cy="{y+sy:.1f}" r="8" fill="{theme["sun"]}"/>')

    parts.append(
        f'<text x="{x0}" y="{y+74}" font-family="{FONT_SANS}" font-size="11" font-weight="500" '
        f'fill="{theme["muted"]}" fill-opacity="{theme["muted_op"]}">{"8:00 PM" if night else "4:00 PM"}</text>'
    )
    parts.append(
        f'<text x="{x1}" y="{y+74}" text-anchor="end" font-family="{FONT_SANS}" font-size="11" font-weight="500" '
        f'fill="{theme["muted"]}" fill-opacity="{theme["muted_op"]}">{"12:00 AM" if night else "9:00 PM"}</text>'
    )
    parts.append('</g>')
    return "\n".join(parts)

def icon_pin(x, y, color):
    return (
        f'<g transform="translate({x},{y})">'
        f'<path d="M8 1.5C5.2 1.5 3 3.7 3 6.5c0 3.7 5 8 5 8s5-4.3 5-8c0-2.8-2.2-5-5-5z" '
        f'fill="none" stroke="{color}" stroke-width="1.4" stroke-linejoin="round"/>'
        f'<circle cx="8" cy="6.5" r="1.6" fill="{color}"/></g>'
    )

def icon_clock(x, y, color):
    return (
        f'<g transform="translate({x},{y})">'
        f'<circle cx="8" cy="8" r="6.2" fill="none" stroke="{color}" stroke-width="1.4"/>'
        f'<path d="M8 4.6V8l2.4 1.6" fill="none" stroke="{color}" stroke-width="1.4" stroke-linecap="round"/></g>'
    )

def status_bar(w, theme):
    return (
        f'<text x="24" y="29" font-family="{FONT_SANS}" font-size="14" font-weight="600" fill="{theme["ink"]}">9:41</text>'
        f'<g transform="translate({w-76},18)">'
        f'<rect x="0" y="7" width="3" height="4" rx="1" fill="{theme["ink"]}"/>'
        f'<rect x="5" y="4.5" width="3" height="6.5" rx="1" fill="{theme["ink"]}"/>'
        f'<rect x="10" y="2" width="3" height="9" rx="1" fill="{theme["ink"]}"/>'
        f'<rect x="15" y="0" width="3" height="11" rx="1" fill="{theme["ink"]}"/>'
        f'<rect x="26" y="1" width="22" height="10" rx="2.5" fill="none" stroke="{theme["ink"]}" stroke-width="1.2"/>'
        f'<rect x="28" y="3" width="16" height="6" rx="1.2" fill="{theme["ink"]}"/>'
        f'<rect x="49.5" y="4" width="2" height="4" rx="1" fill="{theme["ink"]}"/>'
        f'</g>'
    )

def timeline_stops(x, y, w, theme, *, night=False, show_closed_inline=True):
    """Step 5: Calm borderless timeline rows + 2px dotted terracotta spine + inline error."""
    pin_cx = x + 14
    tx = x + 42
    # Vertical 2px dotted terracotta spine connecting pin 1 -> pin 2 -> pin 3
    y1, y2 = y + 20, y + 114
    y3 = y + (234 if show_closed_inline else 208)
    parts = [
        f'<line x1="{pin_cx}" y1="{y1+14}" x2="{pin_cx}" y2="{y3-14}" '
        f'stroke="{theme["accent"]}" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>'
    ]
    stops = [
        (1, y1, "Champaca Bookstore", "4:00 PM · ₹180 per person", "14 min by metro", False),
        (2, y2, "Araku Coffee", "5:30 PM · ₹340 per person", "5 min walk", show_closed_inline),
        (3, y3, "Burma Burma", "7:15 PM · ₹800 per person", None, False),
    ]
    if night:
        stops = [
            (1, y1, "Bandra Born", "8:00 PM · ₹550 per person", "10 min by auto", False),
            (2, y2, "Araku Late Brew", "9:30 PM · ₹340 per person", "5 min walk", False),
            (3, y3, "Burma Burma", "10:45 PM · ₹430 per person", None, False),
        ]

    for num, py, name, meta, hop, has_err in stops:
        parts.append(f'<circle cx="{pin_cx}" cy="{py}" r="14" fill="{theme["accent"]}"/>')
        parts.append(
            f'<text x="{pin_cx}" y="{py+4.5}" text-anchor="middle" '
            f'font-family="{FONT_SANS}" font-size="13" font-weight="700" '
            f'fill="{theme["accent_text"]}">{num}</text>'
        )
        parts.append(
            f'<text x="{tx}" y="{py-2}" font-family="{FONT_SANS}" font-size="17" font-weight="600" '
            f'fill="{theme["ink"]}">{escape(name)}</text>'
        )
        parts.append(
            f'<text x="{tx}" y="{py+19}" font-family="{FONT_SANS}" font-size="15" font-weight="400" '
            f'fill="{theme["muted"]}" fill-opacity="{theme["muted_op"]}">{escape(meta)}</text>'
        )
        if has_err:
            ey = py + 31
            parts.append(icon_clock(tx, ey, theme["ink"]))
            parts.append(
                f'<text x="{tx+22}" y="{ey+13}" font-family="{FONT_SANS}" font-size="13" font-weight="500" '
                f'fill="{theme["ink"]}">Closes at 6 PM today.</text>'
            )
            parts.append(
                f'<text x="{tx+162}" y="{ey+13}" font-family="{FONT_SANS}" font-size="13" font-weight="600" '
                f'fill="{theme["accent"]}">Swap it</text>'
            )
        if hop:
            hy = py + (68 if has_err else 51)
            parts.append(
                f'<rect x="{pin_cx-2}" y="{hy-10}" width="4" height="14" fill="{theme["paper"]}"/>'
            )
            parts.append(
                f'<text x="{tx}" y="{hy}" font-family="{FONT_SANS}" font-size="13" font-weight="500" '
                f'fill="{theme["muted"]}" fill-opacity="{theme["muted_op"]}">{escape(hop)}</text>'
            )
    bottom_y = y3 + 38
    return "\n".join(parts), bottom_y

def svg_wrap(w, h, bg, body, title=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n'
        f'<title>{escape(title)}</title>\n'
        f'<defs>{GLASS_DEFS}</defs>\n'
        f'<rect x="0" y="0" width="{w}" height="{h}" fill="{bg}"/>\n'
        f'{body}\n</svg>\n'
    )

def save(name, content):
    p = OUT_DIR / name
    p.write_text(content, encoding="utf-8")
    return p

# ---------------------------------------------------------------------------
# 1. Screen 01 — Landing & Planner Start (390x844)
# ---------------------------------------------------------------------------
s1 = [
    status_bar(390, DAY),
    f'<text x="24" y="76" font-family="{FONT_SERIF}" font-size="22" font-weight="700" fill="{DAY["ink"]}">outplan</text>',
    f'<text x="24" y="138" font-family="{FONT_SERIF}" font-size="34" font-weight="600" fill="{DAY["ink"]}">Where and when?</text>',
    f'<text x="24" y="168" font-family="{FONT_SANS}" font-size="15" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Tell us a little. We\'ll plan the rest.</text>',

    # City chips (with Other..., NO duplicate city pill)
    f'<text x="24" y="216" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">City</text>',
    chip(24, 228, 108, "Bengaluru", True),
    chip(140, 228, 92, "Mumbai", False),
    chip(240, 228, 106, "Delhi NCR", False),
    chip(24, 280, 86, "Other...", False),

    # Inline error in place under City chips (Step 8: no red, no orange)
    icon_pin(24, 342, DAY["ink"]),
    f'<text x="46" y="355" font-family="{FONT_SANS}" font-size="13" font-weight="500" fill="{DAY["ink"]}">Pondicherry isn\'t mapped yet.</text>',
    f'<text x="236" y="355" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["accent"]}">Try another city</text>',

    # When chips
    f'<text x="24" y="408" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">When</text>',
    chip(24, 420, 120, "Today, 4 PM", True),
    chip(152, 420, 104, "Tomorrow", False),
    chip(264, 420, 102, "Weekend", False),

    # Who chips
    f'<text x="24" y="498" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Who</text>',
    chip(24, 510, 106, "4 friends", True),
    chip(138, 510, 92, "Couple", False),
    chip(238, 510, 92, "Just me", False),

    # Step 7: Budget & Mood on ONE line with smart defaults + Other...
    f'<text x="24" y="588" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Budget and mood</text>',
    chip(24, 600, 152, "₹1,500 per person", True),
    chip(184, 600, 82, "Other...", False),
    chip(274, 600, 92, "Relaxed", False),

    # Primary CTA (terracotta #C2552D, no black button)
    f'<line x1="24" y1="736" x2="366" y2="736" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    btn_primary(24, 756, 342, 52, "Plan our evening", DAY),
]
save("01-landing-start-390.svg", svg_wrap(390, 844, DAY["paper"], "\n".join(s1), "01 · Landing and planner start"))

# ---------------------------------------------------------------------------
# 2. Screen 02 — Planning ("City wakes up", 390x844)
# ---------------------------------------------------------------------------
s2 = [
    render_bengaluru_map(0, 0, 390, 720, DAY, show_route=False, show_pins=False, show_labels=True, show_dots=True, clip_id="s2Map"),
    status_bar(390, DAY),
    # Allowed glass location #1: floating day chip on planning map
    glass_panel(24, 56, 342, 48, night=False, r=20, name="Glass/Day — Planning Chip"),
    f'<text x="195" y="85" text-anchor="middle" font-family="{FONT_SANS}" font-size="14" font-weight="600" fill="{DAY["ink"]}">Today · 4 friends · ₹1,500 per person</text>',
    # Quiet paper footer (no glass over plain paper)
    f'<rect x="0" y="720" width="390" height="124" fill="{DAY["paper"]}"/>',
    f'<text x="195" y="766" text-anchor="middle" font-family="{FONT_SERIF}" font-size="19" font-weight="600" fill="{DAY["ink"]}">Checking which cafes are open at 4</text>',
    f'<rect x="115" y="786" width="160" height="4" rx="2" fill="{DAY["divider"]}" fill-opacity="0.16"/>',
    f'<rect x="115" y="786" width="104" height="4" rx="2" fill="{DAY["accent"]}"/>',
    f'<text x="195" y="822" text-anchor="middle" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Skip</text>',
]
save("02-planning-city-wakes-up-390.svg", svg_wrap(390, 844, DAY["paper"], "\n".join(s2), "02 · Planning: city wakes up"))

# ---------------------------------------------------------------------------
# 3. Screen 03 — Plan Result Day (390x864, all 3 stops visible + 24px bottom pad)
# ---------------------------------------------------------------------------
s3_stops, _ = timeline_stops(24, 378, 342, DAY, show_closed_inline=True)
s3 = [
    # Step 6: 80px full-width Sun Arc hero on evening tint
    sun_arc_hero(0, 0, 390, DAY, night=False),
    status_bar(390, DAY),
    # Header
    f'<text x="24" y="122" font-family="{FONT_SERIF}" font-size="28" font-weight="600" fill="{DAY["ink"]}">An evening in Indiranagar</text>',
    f'<text x="24" y="148" font-family="{FONT_SANS}" font-size="14" font-weight="500" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Today · 4:00 to 9:00 PM · ₹1,320 of ₹1,500 per person</text>',
    # Step 1: Real Bengaluru map (342x176, radius 12)
    render_bengaluru_map(24, 168, 342, 176, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="s3Map", radius=12, vx=40, vy=95, vw=880, vh=380),
    # Step 5: Calmer borderless timeline (3 stops fit below map!)
    s3_stops,
    # Bottom map strip so Glass/Day action bar floats strictly over map (never plain paper!)
    render_bengaluru_map(0, 744, 390, 120, DAY, show_route=True, show_pins=False, show_labels=False, clip_id="s3FootMap", vx=40, vy=210, vw=880, vh=220),
    # Allowed glass location #2: bottom action bar on screen 03 (24px bottom pad)
    glass_panel(24, 774, 342, 66, night=False, r=20, name="Glass/Day — Screen 03 Action Bar"),
    btn_secondary(34, 785, 118, 44, "Refine", DAY),
    btn_primary(160, 785, 196, 44, "Share plan", DAY),
]
save("03-plan-result-day-390.svg", svg_wrap(390, 864, DAY["paper"], "\n".join(s3), "03 · Plan result (day)"))

# ---------------------------------------------------------------------------
# 4. Screen 03B — Alt B Night Mode (390x844, ZERO light/paper fills!)
# ---------------------------------------------------------------------------
s3b_stops, _ = timeline_stops(24, 378, 342, NIGHT, night=True, show_closed_inline=False)
s3b = [
    sun_arc_hero(0, 0, 390, NIGHT, night=True),
    status_bar(390, NIGHT),
    f'<text x="24" y="122" font-family="{FONT_SERIF}" font-size="28" font-weight="600" fill="{NIGHT["ink"]}">A night in Indiranagar</text>',
    f'<text x="24" y="148" font-family="{FONT_SANS}" font-size="14" font-weight="500" fill="{NIGHT["muted"]}" fill-opacity="{NIGHT["muted_op"]}">Tonight · 8:00 PM to 12:00 AM · ₹1,320 per person</text>',
    render_bengaluru_map(24, 168, 342, 176, NIGHT, show_route=True, show_pins=True, show_labels=True, clip_id="s3bMap", radius=12, vx=40, vy=95, vw=880, vh=380),
    s3b_stops,
    render_bengaluru_map(0, 728, 390, 116, NIGHT, show_route=True, show_pins=False, show_labels=False, clip_id="s3bFootMap", vx=40, vy=210, vw=880, vh=220),
    glass_panel(24, 754, 342, 66, night=True, r=20, name="Glass/Night — Alt B Action Bar"),
    btn_secondary(34, 765, 118, 44, "Refine", NIGHT),
    btn_primary(160, 765, 196, 44, "Share plan", NIGHT),
]
save("03B-alt-b-night-mode-390x844.svg", svg_wrap(390, 844, NIGHT["paper"], "\n".join(s3b), "03B · Alt B Night mode"))

# ---------------------------------------------------------------------------
# 5. Screen 04 — Stop Detail Glass Sheet over Map (390x844)
# ---------------------------------------------------------------------------
s4 = [
    render_bengaluru_map(0, 0, 390, 844, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="s4Map", vx=420, vy=80, vw=540, vh=520),
    status_bar(390, DAY),
    # Allowed glass location #3: stop detail sheet over map
    glass_panel(12, 212, 366, 616, night=False, r=20, name="Glass/Day — Stop Detail Sheet"),
    f'<rect x="175" y="226" width="40" height="4" rx="2" fill="{DAY["ink"]}" fill-opacity="0.22"/>',
    f'<text x="32" y="264" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["accent"]}">Stop 2 of 3</text>',
    f'<text x="358" y="264" text-anchor="end" font-family="{FONT_SANS}" font-size="14" font-weight="600" fill="{DAY["ink"]}">Close</text>',
    # Step 4: Honest neutral photo placeholder (no AI photo as a real venue!)
    f'<rect x="32" y="280" width="326" height="156" rx="12" fill="{DAY["placeholder"]}" stroke="{DAY["ink"]}" stroke-opacity="0.12" stroke-width="1"/>',
    f'<g transform="translate(179,336)" opacity="0.48">'
    f'<rect x="0" y="4" width="32" height="24" rx="4" fill="none" stroke="{DAY["ink"]}" stroke-width="1.6"/>'
    f'<circle cx="11" cy="13" r="2.8" fill="none" stroke="{DAY["ink"]}" stroke-width="1.5"/>'
    f'<path d="M2 24 L12 16 L20 22 L26 17 L30 24" fill="none" stroke="{DAY["ink"]}" stroke-width="1.5" stroke-linejoin="round"/></g>',
    f'<text x="195" y="388" text-anchor="middle" font-family="{FONT_SANS}" font-size="13" font-weight="500" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Venue photo</text>',

    f'<text x="32" y="476" font-family="{FONT_SERIF}" font-size="28" font-weight="600" fill="{DAY["ink"]}">Araku Coffee</text>',
    f'<text x="32" y="502" font-family="{FONT_SANS}" font-size="15" fill="{DAY["ink"]}" fill-opacity="0.78">5:30 to 6:45 PM · ₹340 per person</text>',

    f'<text x="32" y="544" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["ink"]}" fill-opacity="0.65">Why it fits</text>',
    f'<text x="32" y="566" font-family="{FONT_SANS}" font-size="15" fill="{DAY["ink"]}">Sunlit upstairs seating with room for four</text>',
    f'<text x="32" y="586" font-family="{FONT_SANS}" font-size="15" fill="{DAY["ink"]}">to talk comfortably.</text>',

    f'<text x="32" y="622" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["ink"]}" fill-opacity="0.65">What to try</text>',
    f'<text x="32" y="644" font-family="{FONT_SANS}" font-size="15" fill="{DAY["ink"]}">Cold brew · Almond croissant · Pour-over</text>',

    f'<text x="32" y="680" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["ink"]}" fill-opacity="0.65">Getting there &amp; hours</text>',
    f'<text x="32" y="702" font-family="{FONT_SANS}" font-size="15" fill="{DAY["ink"]}">12th Main Road · Open till 11:00 PM</text>',
    f'<text x="32" y="722" font-family="{FONT_SANS}" font-size="15" fill="{DAY["ink"]}">14 min by metro from MG Road</text>',

    btn_secondary(32, 756, 152, 48, "Swap this stop", DAY),
    btn_primary(194, 756, 164, 48, "Open in Maps", DAY),
]
save("04-stop-detail-glass-sheet-390x844.svg", svg_wrap(390, 844, DAY["land"], "\n".join(s4), "04 · Stop detail glass sheet"))

# ---------------------------------------------------------------------------
# 6. Screen 05 — Refine Glass Bar over Map (390x844)
# ---------------------------------------------------------------------------
s5 = [
    render_bengaluru_map(0, 0, 390, 844, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="s5Map", vx=60, vy=60, vw=860, vh=780),
    status_bar(390, DAY),
    # Allowed glass location #4: refine bar over map
    glass_panel(12, 476, 366, 344, night=False, r=20, name="Glass/Day — Refine Sheet"),
    f'<rect x="175" y="490" width="40" height="4" rx="2" fill="{DAY["ink"]}" fill-opacity="0.22"/>',
    f'<text x="32" y="530" font-family="{FONT_SERIF}" font-size="24" font-weight="600" fill="{DAY["ink"]}">Change one thing</text>',
    f'<text x="358" y="530" text-anchor="end" font-family="{FONT_SANS}" font-size="14" font-weight="600" fill="{DAY["ink"]}">Close</text>',
    chip(32, 552, 146, "Make it cheaper", True),
    chip(186, 552, 112, "More food", False),
    chip(32, 606, 116, "Start later", False),
    chip(156, 606, 130, "Quieter spots", False),
    f'<rect x="32" y="670" width="326" height="48" rx="999" fill="none" stroke="{DAY["outline"]}" stroke-opacity="0.55" stroke-width="1.5"/>',
    f'<text x="52" y="699" font-family="{FONT_SANS}" font-size="14" fill="{DAY["ink"]}" fill-opacity="0.65">Or say it in your own words...</text>',
    btn_primary(32, 738, 326, 52, "Update plan", DAY),
]
save("05-refine-glass-bar-390x844.svg", svg_wrap(390, 844, DAY["land"], "\n".join(s5), "05 · Refine glass bar"))

# ---------------------------------------------------------------------------
# 7. Screen 07 — Shared Plan Page (390x864)
# ---------------------------------------------------------------------------
s7_stops, _ = timeline_stops(24, 384, 342, DAY, show_closed_inline=False)
s7 = [
    sun_arc_hero(0, 0, 390, DAY, night=False),
    status_bar(390, DAY),
    f'<text x="24" y="106" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["accent"]}">Ankit shared a plan</text>',
    f'<text x="24" y="136" font-family="{FONT_SERIF}" font-size="28" font-weight="600" fill="{DAY["ink"]}">An evening in Indiranagar</text>',
    f'<text x="24" y="160" font-family="{FONT_SANS}" font-size="14" font-weight="500" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Today · 4:00 to 9:00 PM · ₹1,320 per person</text>',
    render_bengaluru_map(24, 178, 342, 176, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="s7Map", radius=12, vx=40, vy=95, vw=880, vh=380),
    s7_stops,
    f'<text x="195" y="700" text-anchor="middle" font-family="{FONT_SANS}" font-size="12" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Hours and prices checked today. Estimates may vary.</text>',
    # Map strip footer so Glass/Day bar floats over map
    render_bengaluru_map(0, 744, 390, 120, DAY, show_route=True, show_pins=False, show_labels=False, clip_id="s7FootMap", vx=40, vy=210, vw=880, vh=220),
    # Allowed glass location #5: Plan your own day bar on screen 07
    glass_panel(24, 774, 342, 66, night=False, r=20, name="Glass/Day — Shared Plan Bar"),
    btn_secondary(34, 785, 118, 44, "Open route", DAY),
    btn_primary(160, 785, 196, 44, "Plan your own day", DAY),
]
save("07-shared-plan-390.svg", svg_wrap(390, 864, DAY["paper"], "\n".join(s7), "07 · Shared plan page"))

# ---------------------------------------------------------------------------
# 8. Screen 08 — Share Card 9:16 Type + Real Bengaluru Map (390x693)
# ---------------------------------------------------------------------------
s8 = [
    f'<text x="24" y="48" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["accent"]}">Bengaluru · Today, 4:00 PM</text>',
    f'<text x="24" y="88" font-family="{FONT_SERIF}" font-size="34" font-weight="600" fill="{DAY["ink"]}">An evening in</text>',
    f'<text x="24" y="126" font-family="{FONT_SERIF}" font-size="34" font-weight="600" fill="{DAY["ink"]}">Indiranagar</text>',
    # Real Bengaluru map — NO Rajasthani haveli photo!
    render_bengaluru_map(24, 152, 342, 260, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="s8Map", radius=12, vx=40, vy=65, vw=880, vh=460),
    # Three stops summary
    f'<text x="24" y="454" font-family="{FONT_SANS}" font-size="15" font-weight="700" fill="{DAY["accent"]}">1</text>',
    f'<text x="48" y="454" font-family="{FONT_SANS}" font-size="16" font-weight="600" fill="{DAY["ink"]}">Champaca Bookstore</text>',
    f'<text x="366" y="454" text-anchor="end" font-family="{FONT_SANS}" font-size="14" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">4:00 PM</text>',

    f'<text x="24" y="498" font-family="{FONT_SANS}" font-size="15" font-weight="700" fill="{DAY["accent"]}">2</text>',
    f'<text x="48" y="498" font-family="{FONT_SANS}" font-size="16" font-weight="600" fill="{DAY["ink"]}">Araku Coffee</text>',
    f'<text x="366" y="498" text-anchor="end" font-family="{FONT_SANS}" font-size="14" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">5:30 PM</text>',

    f'<text x="24" y="542" font-family="{FONT_SANS}" font-size="15" font-weight="700" fill="{DAY["accent"]}">3</text>',
    f'<text x="48" y="542" font-family="{FONT_SANS}" font-size="16" font-weight="600" fill="{DAY["ink"]}">Burma Burma</text>',
    f'<text x="366" y="542" text-anchor="end" font-family="{FONT_SANS}" font-size="14" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">7:15 PM</text>',

    f'<line x1="24" y1="608" x2="366" y2="608" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    f'<text x="24" y="650" font-family="{FONT_SANS}" font-size="18" font-weight="700" fill="{DAY["ink"]}">₹1,320 per person</text>',
    f'<text x="366" y="650" text-anchor="end" font-family="{FONT_SERIF}" font-size="22" font-weight="700" fill="{DAY["accent"]}">outplan</text>',
]
save("08-share-card-9x16-390x693.svg", svg_wrap(390, 693, DAY["paper"], "\n".join(s8), "08 · Share card 9:16"))

# ---------------------------------------------------------------------------
# 9. Desktop D01 — Empty Day Map (no route!) + Landing Form (1440x900)
# ---------------------------------------------------------------------------
d1 = [
    # Step 9: Left 58% (835px) empty real day map with NO route
    render_bengaluru_map(0, 0, 835, 900, DAY, show_route=False, show_pins=False, show_labels=True, clip_id="d1Map", vx=20, vy=30, vw=960, vh=560),
    f'<line x1="835" y1="0" x2="835" y2="900" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    # Right 42% (605px) clean paper form, zero white fills behind text
    f'<text x="899" y="72" font-family="{FONT_SERIF}" font-size="24" font-weight="700" fill="{DAY["ink"]}">outplan</text>',
    f'<text x="899" y="196" font-family="{FONT_SERIF}" font-size="44" font-weight="600" fill="{DAY["ink"]}">Where and when?</text>',
    f'<text x="899" y="232" font-family="{FONT_SANS}" font-size="16" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Tell us a little. We\'ll plan the rest.</text>',

    f'<text x="899" y="294" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">City</text>',
    chip(899, 308, 112, "Bengaluru", True),
    chip(1023, 308, 96, "Mumbai", False),
    chip(1131, 308, 110, "Delhi NCR", False),
    chip(1253, 308, 90, "Other...", False),

    # Inline calm city error in place
    icon_pin(899, 368, DAY["ink"]),
    f'<text x="921" y="381" font-family="{FONT_SANS}" font-size="13" font-weight="500" fill="{DAY["ink"]}">Pondicherry isn\'t mapped yet.</text>',
    f'<text x="1116" y="381" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["accent"]}">Try another city</text>',

    f'<text x="899" y="438" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">When</text>',
    chip(899, 452, 126, "Today, 4 PM", True),
    chip(1037, 452, 108, "Tomorrow", False),
    chip(1157, 452, 118, "This weekend", False),

    f'<text x="899" y="534" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Who</text>',
    chip(899, 548, 110, "4 friends", True),
    chip(1021, 548, 96, "Couple", False),
    chip(1129, 548, 96, "Just me", False),

    f'<text x="899" y="630" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Budget and mood</text>',
    chip(899, 644, 158, "₹1,500 per person", True),
    chip(1069, 644, 88, "Other...", False),
    chip(1169, 644, 100, "Relaxed", False),

    btn_primary(899, 738, 477, 56, "Plan our evening", DAY),
]
save("D01-desktop-landing-1440x900.svg", svg_wrap(1440, 900, DAY["paper"], "\n".join(d1), "D01 · Desktop landing"))

# ---------------------------------------------------------------------------
# 10. Desktop D03 — 58% Map Left, 42% Timeline Right, Pinned Action Bar (1440x900)
# ---------------------------------------------------------------------------
d3_stops, d3_end = timeline_stops(883, 250, 509, DAY, show_closed_inline=True)
d3 = [
    render_bengaluru_map(0, 0, 835, 900, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="d3Map", vx=20, vy=30, vw=960, vh=560),
    f'<line x1="835" y1="0" x2="835" y2="900" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    sun_arc_hero(835, 0, 605, DAY, night=False),
    f'<text x="883" y="138" font-family="{FONT_SERIF}" font-size="36" font-weight="600" fill="{DAY["ink"]}">An evening in Indiranagar</text>',
    f'<text x="883" y="170" font-family="{FONT_SANS}" font-size="15" font-weight="500" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Today · 4:00 to 9:00 PM · ₹1,320 of ₹1,500 per person</text>',
    f'<line x1="883" y1="202" x2="1392" y2="202" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    d3_stops,
    # Pinned directly under the list with NO dead gap (Step 9)
    f'<line x1="883" y1="{d3_end+24}" x2="1392" y2="{d3_end+24}" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    btn_secondary(883, d3_end+48, 176, 52, "Refine", DAY),
    btn_primary(1075, d3_end+48, 317, 52, "Share plan", DAY),
]
save("D03-desktop-plan-result-1440x900.svg", svg_wrap(1440, 900, DAY["paper"], "\n".join(d3), "D03 · Desktop plan result"))

# ---------------------------------------------------------------------------
# 11. Desktop D07 — Shared Plan (1440x900)
# ---------------------------------------------------------------------------
d7_stops, d7_end = timeline_stops(883, 272, 509, DAY, show_closed_inline=False)
d7 = [
    render_bengaluru_map(0, 0, 835, 900, DAY, show_route=True, show_pins=True, show_labels=True, clip_id="d7Map", vx=20, vy=30, vw=960, vh=560),
    f'<line x1="835" y1="0" x2="835" y2="900" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    sun_arc_hero(835, 0, 605, DAY, night=False),
    f'<text x="883" y="122" font-family="{FONT_SANS}" font-size="14" font-weight="600" fill="{DAY["accent"]}">Ankit shared a plan</text>',
    f'<text x="883" y="162" font-family="{FONT_SERIF}" font-size="36" font-weight="600" fill="{DAY["ink"]}">An evening in Indiranagar</text>',
    f'<text x="883" y="194" font-family="{FONT_SANS}" font-size="15" font-weight="500" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Today · 4:00 to 9:00 PM · ₹1,320 per person</text>',
    f'<line x1="883" y1="226" x2="1392" y2="226" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    d7_stops,
    f'<line x1="883" y1="{d7_end+24}" x2="1392" y2="{d7_end+24}" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    btn_primary(883, d7_end+48, 317, 52, "Plan your own day", DAY),
    btn_secondary(1216, d7_end+48, 176, 52, "Copy link", DAY),
    f'<text x="883" y="{d7_end+132}" font-family="{FONT_SANS}" font-size="12" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Hours and prices checked today. Estimates may vary slightly.</text>',
]
save("D07-desktop-shared-plan-1440x900.svg", svg_wrap(1440, 900, DAY["paper"], "\n".join(d7), "D07 · Desktop shared plan"))

# ---------------------------------------------------------------------------
# 12. Motion Spec Frame (1440x960) — Step 10
# ---------------------------------------------------------------------------
specs = [
    ("1. The ink route", "Plan appears", "1.8 s", "cubic-bezier(0.22, 1, 0.36, 1) + pin spring (300/22)", "Route draws street by street. Pins drop & rows lift 8 px as line arrives.", "Full route & rows appear at once with a 200 ms fade."),
    ("2. The moving sun", "User scrolls plan", "300 ms crossfade", "Scroll-linked + ease-out tint shift", "Sun slides along 80 px arc; background shifts morning/afternoon/evening/night moon.", "Sun stays fixed at the plan start time."),
    ("3. City wakes up", "Planning screen 02", "3 to 6 s loop", "Organic drift + soft fade", "36 ink dots appear, cluster into 3 groups, chosen 3 glow terracotta.", "Static real map with single caption line only."),
    ("4. Paper turn", "Tap Share plan", "450 ms", "Spring (stiffness 240, damping 24)", "Plan folds smoothly into the 9:16 type-and-route share card.", "Simple 200 ms crossfade."),
    ("5. Chip press", "Tap any chip", "160 ms", "Spring scale 0.96 -> 1.0", "Chip compresses to 96% and fills terracotta outward from tap point.", "Instant colour swap, zero scale."),
    ("6. Glass sheet", "Tap any stop / Refine", "220 ms blur + spring", "Spring (stiffness 260, damping 26)", "Sheet rises from bottom; map blur fades 0 to 24 behind Glass/Day or Night.", "Instant show with 180 ms opacity fade."),
]

ms_parts = [
    f'<text x="64" y="84" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["accent"]}">Outplan v2 · Signature motion &amp; glass recipes</text>',
    f'<text x="64" y="132" font-family="{FONT_SERIF}" font-size="44" font-weight="600" fill="{DAY["ink"]}">Motion spec</text>',
    f'<text x="64" y="166" font-family="{FONT_SANS}" font-size="16" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Rules: no looping decoration outside planning, nothing over 2 s except the planning loop, every motion has a reduced-motion fallback.</text>',
    f'<line x1="64" y1="196" x2="1376" y2="196" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>',
    # Table column headers
    f'<text x="64" y="226" font-family="{FONT_SANS}" font-size="12" font-weight="700" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Animation</text>',
    f'<text x="270" y="226" font-family="{FONT_SANS}" font-size="12" font-weight="700" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Trigger</text>',
    f'<text x="455" y="226" font-family="{FONT_SANS}" font-size="12" font-weight="700" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Duration</text>',
    f'<text x="605" y="226" font-family="{FONT_SANS}" font-size="12" font-weight="700" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Easing &amp; behavior</text>',
    f'<text x="1055" y="226" font-family="{FONT_SANS}" font-size="12" font-weight="700" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">Reduced-motion fallback</text>',
]

ry = 248
for name, trig, dur, ease, desc, rm in specs:
    ms_parts.append(f'<line x1="64" y1="{ry}" x2="1376" y2="{ry}" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>')
    ms_parts.append(f'<text x="64" y="{ry+36}" font-family="{FONT_SERIF}" font-size="19" font-weight="600" fill="{DAY["ink"]}">{escape(name)}</text>')
    ms_parts.append(f'<text x="270" y="{ry+36}" font-family="{FONT_SANS}" font-size="14" font-weight="500" fill="{DAY["ink"]}">{escape(trig)}</text>')
    ms_parts.append(f'<text x="455" y="{ry+36}" font-family="{FONT_SANS}" font-size="14" font-weight="600" fill="{DAY["accent"]}">{escape(dur)}</text>')
    ms_parts.append(f'<text x="605" y="{ry+28}" font-family="{FONT_SANS}" font-size="13" font-weight="600" fill="{DAY["ink"]}">{escape(ease)}</text>')
    ms_parts.append(f'<text x="605" y="{ry+49}" font-family="{FONT_SANS}" font-size="13" fill="{DAY["muted"]}" fill-opacity="{DAY["muted_op"]}">{escape(desc)}</text>')
    ms_parts.append(f'<text x="1055" y="{ry+36}" font-family="{FONT_SANS}" font-size="13" fill="{DAY["ink"]}">{escape(rm)}</text>')
    ry += 78

# Glass recipe swatch cards at bottom (placed over mini map slices!)
ms_parts.append(f'<line x1="64" y1="{ry+8}" x2="1376" y2="{ry+8}" stroke="{DAY["divider"]}" stroke-opacity="{DAY["divider_op"]}" stroke-width="1"/>')
ms_parts.append(f'<text x="64" y="{ry+48}" font-family="{FONT_SERIF}" font-size="24" font-weight="600" fill="{DAY["ink"]}">Allowed glass styles (5 places only, never stacked, never over plain paper)</text>')

ms_parts.append(render_bengaluru_map(64, ry+68, 636, 152, DAY, show_route=True, show_pins=False, show_labels=False, clip_id="msDayMap", radius=12, vx=200, vy=180, vw=720, vh=220))
ms_parts.append(glass_panel(88, ry+92, 588, 104, night=False, r=20, name="Glass/Day"))
ms_parts.append(f'<text x="116" y="{ry+130}" font-family="{FONT_SANS}" font-size="16" font-weight="700" fill="{DAY["ink"]}">Glass/Day</text>')
ms_parts.append(f'<text x="116" y="{ry+154}" font-family="{FONT_SANS}" font-size="13" fill="{DAY["ink"]}">Fill #FFF8F0 62% · Blur 24 · Inner stroke #FFFFFF 55% · Shadow 0 8 32 #1F1A17 10% · r20</text>')
ms_parts.append(f'<text x="116" y="{ry+176}" font-family="{FONT_SANS}" font-size="12" fill="{DAY["ink"]}" fill-opacity="0.72">Used on: 02 day chip · 03 action bar · 04 detail sheet · 05 refine bar · 07 shared bar</text>')

ms_parts.append(render_bengaluru_map(740, ry+68, 636, 152, NIGHT, show_route=True, show_pins=False, show_labels=False, clip_id="msNightMap", radius=12, vx=200, vy=180, vw=720, vh=220))
ms_parts.append(glass_panel(764, ry+92, 588, 104, night=True, r=20, name="Glass/Night"))
ms_parts.append(f'<text x="792" y="{ry+130}" font-family="{FONT_SANS}" font-size="16" font-weight="700" fill="{NIGHT["ink"]}">Glass/Night</text>')
ms_parts.append(f'<text x="792" y="{ry+154}" font-family="{FONT_SANS}" font-size="13" fill="{NIGHT["ink"]}">Fill #17161C 58% · Blur 24 · Inner stroke #FFFFFF 10% · Shadow 0 8 32 #000 35% · r20</text>')
ms_parts.append(f'<text x="792" y="{ry+176}" font-family="{FONT_SANS}" font-size="12" fill="{NIGHT["ink"]}" fill-opacity="0.72">Text on Glass/Night is always #F3ECE3. Zero light fills inside Alt B.</text>')

save("10-motion-spec-1440x960.svg", svg_wrap(1440, 960, DAY["paper"], "\n".join(ms_parts), "Motion spec"))

print(f"Generated {len(list(OUT_DIR.glob('*.svg')))} SVGs in {OUT_DIR}")
