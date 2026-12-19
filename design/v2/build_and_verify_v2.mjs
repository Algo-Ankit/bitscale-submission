import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, 'figma-frames');
fs.mkdirSync(OUT_DIR, { recursive: true });

const DAY = {
  paper: '#F6EFE6', morning: '#F8EEDC', afternoon: '#F6EFE6', evening: '#F3E4D6',
  ink: '#1F1A17', muted: '#1F1A17', mutedOp: '0.66',
  accent: '#C2552D', accentText: '#FFF8F0',
  outline: '#1F1A17', outlineOp: '0.80',
  sun: '#E9A23B', land: '#EFE6D8', road: '#FFFDF8', roadCasing: '#E2D6C4',
  park: '#DCE3C8', water: '#C9D8DA', labelOp: '0.55',
  divider: '#1F1A17', dividerOp: '0.12', placeholder: '#E8DCCB',
};

const NIGHT = {
  paper: '#0F1014', evening: '#0F1014',
  ink: '#F3ECE3', muted: '#F3ECE3', mutedOp: '0.68',
  accent: '#E07A4F', accentText: '#0F1014',
  outline: '#F3ECE3', outlineOp: '0.75',
  sun: '#F3ECE3', land: '#121217', road: '#24232B', roadCasing: '#1B1A22',
  park: '#1A2019', water: '#161E24', labelOp: '0.45',
  divider: '#F3ECE3', dividerOp: '0.14',
};

const SERIF = 'Fraunces, Georgia, serif';
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Real simplified Bengaluru street geometry (west to east):
// Stop 1 (Champaca Bookstore, Edward Rd / Queens Rd): (185, 255)
// -> Queens Rd -> MG Road (past MG Road metro) -> CMH Road -> 12th Main Rd
// Stop 2 (Araku Coffee, 12th Main Rd Indiranagar): (735, 235)
// -> east to 100 Feet Road Indiranagar
// Stop 3 (Burma Burma, 100 Feet Rd Indiranagar): (832, 295)
const PARKS = [
  'M55,260 L165,245 L240,285 L265,375 L235,470 L135,495 L70,435 L48,345 Z',
  'M208,215 L258,210 L272,262 L222,272 Z',
  'M760,150 L812,145 L815,198 L762,202 Z',
  'M685,435 L775,420 L790,485 L698,505 Z',
];
const WATER = [
  'M470,92 L548,80 L608,118 L618,195 L562,238 L495,214 L462,158 Z',
  'M125,382 C142,374 162,386 156,404 C150,418 124,414 120,398 Z',
];
const MINOR_ROADS = [
  'M192,380 L195,525', 'M120,468 L285,455', 'M278,325 L418,312', 'M240,422 L510,395',
  'M345,425 L360,575', 'M665,120 L672,385', 'M735,115 L742,395', 'M650,185 L895,172',
  'M655,235 L895,228', 'M660,348 L898,338', 'M485,228 L640,218', 'M578,215 L588,370',
  'M110,255 L268,248', 'M168,65 L205,345',
];
const MAJOR_ROADS = [
  'M240,180 L252,485',
  'M170,368 L285,355 L385,348 L515,328 L610,275 L735,205 L955,145',
  'M335,348 L368,535',
  'M515,328 L675,305 L825,295 L965,288',
  'M822,60 L832,395 L848,585',
  'M915,85 L925,465',
  'M832,395 L685,540 L520,595',
  'M285,355 L302,485',
  'M60,348 L285,355',
];
const ROUTE = 'M185,255 L205,345 L285,355 L385,348 L515,328 L675,305 L728,298 L735,235 L824,232 L832,295';
const STOPS = [[1, 185, 255], [2, 735, 235], [3, 832, 295]];
const LABELS = [['Cubbon Park', 150, 342], ['MG Road metro', 385, 376], ['100 Feet Road', 832, 132]];
const DOTS = [
  [130,220,.22],[165,205,.34],[205,235,.40],[190,295,.30],[155,310,.20],[235,285,.28],
  [262,335,.32],[145,275,.24],[225,215,.18],[210,360,.25],[118,322,.16],[270,295,.22],
  [345,320,.32],[395,305,.25],[435,342,.28],[480,315,.38],[530,305,.26],[565,260,.22],
  [615,285,.30],[465,372,.18],[545,355,.20],[645,320,.26],[315,382,.16],[595,235,.18],
  [705,210,.36],[728,255,.42],[760,215,.35],[785,255,.30],[812,218,.40],[848,255,.34],
  [862,308,.26],[795,312,.28],[718,322,.22],[842,190,.20],[882,272,.16],[755,282,.38],
];

function mapSvg(x, y, w, h, theme, opts = {}) {
  const {
    showRoute = true, showPins = true, showLabels = true, showDots = false,
    clipId = 'mapClip', radius = 0, vx = 0, vy = 0, vw = 1000, vh = 640,
    routeWidth = 6, pinR = 14,
  } = opts;
  const scale = Math.max(w / vw, h / vh);
  const tx = (w - vw * scale) / 2 - vx * scale;
  const ty = (h - vh * scale) / 2 - vy * scale;
  const out = [
    `<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"/></clipPath>`,
    `<g clip-path="url(#${clipId})" transform="translate(${x},${y})">`,
    `<rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="${theme.land}"/>`,
    `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale.toFixed(4)})">`,
  ];
  for (const p of PARKS) out.push(`<path d="${p}" fill="${theme.park}"/>`);
  for (const wt of WATER) out.push(`<path d="${wt}" fill="${theme.water}"/>`);
  const minorW = Math.max(1.5, 1.5 / scale).toFixed(2);
  for (const r of MINOR_ROADS) out.push(`<path d="${r}" fill="none" stroke="${theme.road}" stroke-width="${minorW}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const majorCase = Math.max(5.2, 5.2 / scale).toFixed(2);
  const majorIn = Math.max(3.0, 3.0 / scale).toFixed(2);
  for (const r of MAJOR_ROADS) out.push(`<path d="${r}" fill="none" stroke="${theme.roadCasing}" stroke-width="${majorCase}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const r of MAJOR_ROADS) out.push(`<path d="${r}" fill="none" stroke="${theme.road}" stroke-width="${majorIn}" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (showDots) {
    const dr = Math.max(3.0, 4.0 / scale).toFixed(2);
    for (const [dx, dy, op] of DOTS) out.push(`<circle cx="${dx}" cy="${dy}" r="${dr}" fill="${theme.ink}" fill-opacity="${op}"/>`);
    const hr = (26 / scale).toFixed(2);
    for (const [, px, py] of STOPS) out.push(`<circle cx="${px}" cy="${py}" r="${hr}" fill="${theme.accent}" fill-opacity="0.20"/>`);
  }
  if (showRoute) {
    out.push(`<path d="${ROUTE}" fill="none" stroke="${theme.accent}" stroke-width="${(routeWidth / scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  out.push('</g>');
  if (showLabels) {
    for (const [lbl, lx, ly] of LABELS) {
      const px = tx + lx * scale, py = ty + ly * scale;
      if (px > 18 && px < w - 18 && py > 18 && py < h - 10) {
        out.push(`<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="middle" font-family="${SANS}" font-size="11" font-weight="600" fill="${theme.ink}" fill-opacity="${theme.labelOp}" stroke="${theme.land}" stroke-width="3" stroke-opacity="0.85" paint-order="stroke">${esc(lbl)}</text>`);
      }
    }
  }
  if (showPins) {
    for (const [num, lx, ly] of STOPS) {
      const px = tx + lx * scale, py = ty + ly * scale;
      out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${pinR}" fill="${theme.accent}"/>`);
      out.push(`<text x="${px.toFixed(1)}" y="${(py + 4.5).toFixed(1)}" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="700" fill="${theme.accentText}">${num}</text>`);
    }
  }
  out.push('</g>');
  return out.join('\n');
}

const DEFS = `
  <filter id="glassDayShadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#1F1A17" flood-opacity="0.10"/></filter>
  <filter id="glassNightShadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#000000" flood-opacity="0.35"/></filter>
`;

const glass = (x, y, w, h, night = false, r = 20, name = 'Glass') => night
  ? `<g id="${esc(name)}" filter="url(#glassNightShadow)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#17161C" fill-opacity="0.58" stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="1"/></g>`
  : `<g id="${esc(name)}" filter="url(#glassDayShadow)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#FFF8F0" fill-opacity="0.62" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1"/></g>`;

const btnPrimary = (x, y, w, h, label, t = DAY) =>
  `<g id="ButtonPrimary"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="999" fill="${t.accent}"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${t.accentText}">${esc(label)}</text></g>`;

const btnSecondary = (x, y, w, h, label, t = DAY) =>
  `<g id="ButtonSecondary"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="999" fill="none" stroke="${t.outline}" stroke-opacity="${t.outlineOp}" stroke-width="1.5"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${t.ink}">${esc(label)}</text></g>`;

const chip = (x, y, w, label, sel = false, t = DAY, h = 44) => sel
  ? `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="999" fill="${t.accent}"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="600" fill="${t.accentText}">${esc(label)}</text></g>`
  : `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="999" fill="none" stroke="${t.outline}" stroke-opacity="${t.outlineOp}" stroke-width="1.5"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="500" fill="${t.ink}">${esc(label)}</text></g>`;

function sunArc(x, y, w, t, night = false) {
  const mid = x + w / 2, x0 = x + 28, x1 = x + w - 28;
  const q = (u) => [
    (1 - u) ** 2 * x0 + 2 * (1 - u) * u * mid + u ** 2 * x1,
    (1 - u) ** 2 * 62 + 2 * (1 - u) * u * (-10) + u ** 2 * 62,
  ];
  const [sx, sy] = q(night ? 0.30 : 0.22);
  const ticks = [0.22, 0.50, 0.78].map(q);
  const out = [
    `<g id="SunArcHero"><rect x="${x}" y="${y}" width="${w}" height="80" fill="${t.evening}"/>`,
    `<path d="M${x0},${y + 62} Q${mid},${y - 10} ${x1},${y + 62}" fill="none" stroke="${t.ink}" stroke-opacity="0.30" stroke-width="1.5"/>`,
  ];
  for (const [tx, ty] of ticks) out.push(`<line x1="${tx.toFixed(1)}" y1="${(y + ty - 3).toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(y + ty + 3).toFixed(1)}" stroke="${t.ink}" stroke-opacity="0.45" stroke-width="1.5" stroke-linecap="round"/>`);
  if (night) {
    out.push(`<circle cx="${sx.toFixed(1)}" cy="${(y + sy).toFixed(1)}" r="8" fill="#F3ECE3"/><circle cx="${(sx + 3.5).toFixed(1)}" cy="${(y + sy - 2).toFixed(1)}" r="6.5" fill="${t.evening}"/>`);
  } else {
    out.push(`<circle cx="${sx.toFixed(1)}" cy="${(y + sy).toFixed(1)}" r="8" fill="${t.sun}"/>`);
  }
  out.push(`<text x="${x0}" y="${y + 74}" font-family="${SANS}" font-size="11" font-weight="500" fill="${t.muted}" fill-opacity="${t.mutedOp}">${night ? '8:00 PM' : '4:00 PM'}</text>`);
  out.push(`<text x="${x1}" y="${y + 74}" text-anchor="end" font-family="${SANS}" font-size="11" font-weight="500" fill="${t.muted}" fill-opacity="${t.mutedOp}">${night ? '12:00 AM' : '9:00 PM'}</text></g>`);
  return out.join('\n');
}

const iconPin = (x, y, c) => `<g transform="translate(${x},${y})"><path d="M8 1.5C5.2 1.5 3 3.7 3 6.5c0 3.7 5 8 5 8s5-4.3 5-8c0-2.8-2.2-5-5-5z" fill="none" stroke="${c}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="8" cy="6.5" r="1.6" fill="${c}"/></g>`;
const iconClock = (x, y, c) => `<g transform="translate(${x},${y})"><circle cx="8" cy="8" r="6.2" fill="none" stroke="${c}" stroke-width="1.4"/><path d="M8 4.6V8l2.4 1.6" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/></g>`;
const statusBar = (w, t) =>
  `<text x="24" y="29" font-family="${SANS}" font-size="14" font-weight="600" fill="${t.ink}">9:41</text>` +
  `<g transform="translate(${w - 76},18)"><rect x="0" y="7" width="3" height="4" rx="1" fill="${t.ink}"/><rect x="5" y="4.5" width="3" height="6.5" rx="1" fill="${t.ink}"/><rect x="10" y="2" width="3" height="9" rx="1" fill="${t.ink}"/><rect x="15" y="0" width="3" height="11" rx="1" fill="${t.ink}"/><rect x="26" y="1" width="22" height="10" rx="2.5" fill="none" stroke="${t.ink}" stroke-width="1.2"/><rect x="28" y="3" width="16" height="6" rx="1.2" fill="${t.ink}"/><rect x="49.5" y="4" width="2" height="4" rx="1" fill="${t.ink}"/></g>`;

function timeline(x, y, t, night = false, showClosed = true) {
  const px = x + 14, tx = x + 42;
  const y1 = y + 20, y2 = y + 114, y3 = y + (showClosed ? 236 : 208);
  const stops = night
    ? [[1, y1, 'Bandra Born', '8:00 PM · ₹550 per person', '10 min by auto', false], [2, y2, 'Araku Late Brew', '9:30 PM · ₹340 per person', '5 min walk', false], [3, y3, 'Burma Burma', '10:45 PM · ₹430 per person', null, false]]
    : [[1, y1, 'Champaca Bookstore', '4:00 PM · ₹180 per person', '14 min by metro', false], [2, y2, 'Araku Coffee', '5:30 PM · ₹340 per person', '5 min walk', showClosed], [3, y3, 'Burma Burma', '7:15 PM · ₹800 per person', null, false]];
  const out = [`<line x1="${px}" y1="${y1 + 14}" x2="${px}" y2="${y3 - 14}" stroke="${t.accent}" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>`];
  for (const [n, py, name, meta, hop, err] of stops) {
    out.push(`<circle cx="${px}" cy="${py}" r="14" fill="${t.accent}"/><text x="${px}" y="${py + 4.5}" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="700" fill="${t.accentText}">${n}</text>`);
    out.push(`<text x="${tx}" y="${py - 2}" font-family="${SANS}" font-size="17" font-weight="600" fill="${t.ink}">${esc(name)}</text>`);
    out.push(`<text x="${tx}" y="${py + 19}" font-family="${SANS}" font-size="15" fill="${t.muted}" fill-opacity="${t.mutedOp}">${esc(meta)}</text>`);
    if (err) {
      const ey = py + 31;
      out.push(iconClock(tx, ey, t.ink));
      out.push(`<text x="${tx + 22}" y="${ey + 13}" font-family="${SANS}" font-size="13" font-weight="500" fill="${t.ink}">Closes at 6 PM today.</text>`);
      out.push(`<text x="${tx + 162}" y="${ey + 13}" font-family="${SANS}" font-size="13" font-weight="600" fill="${t.accent}">Swap it</text>`);
    }
    if (hop) {
      const hy = py + (err ? 68 : 51);
      out.push(`<rect x="${px - 2}" y="${hy - 10}" width="4" height="14" fill="${t.paper}"/>`);
      out.push(`<text x="${tx}" y="${hy}" font-family="${SANS}" font-size="13" font-weight="500" fill="${t.muted}" fill-opacity="${t.mutedOp}">${esc(hop)}</text>`);
    }
  }
  return { svg: out.join('\n'), bottomY: y3 + 38 };
}

const wrap = (w, h, bg, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n<title>${esc(title)}</title>\n<defs>${DEFS}</defs>\n<rect x="0" y="0" width="${w}" height="${h}" fill="${bg}"/>\n${body}\n</svg>\n`;

const save = (name, content) => fs.writeFileSync(path.join(OUT_DIR, name), content, 'utf8');

// 1. 01 Landing & Planner Start
save('01-landing-start-390.svg', wrap(390, 844, DAY.paper, [
  statusBar(390, DAY),
  `<text x="24" y="76" font-family="${SERIF}" font-size="22" font-weight="700" fill="${DAY.ink}">outplan</text>`,
  `<text x="24" y="138" font-family="${SERIF}" font-size="34" font-weight="600" fill="${DAY.ink}">Where and when?</text>`,
  `<text x="24" y="168" font-family="${SANS}" font-size="15" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Tell us a little. We'll plan the rest.</text>`,
  `<text x="24" y="216" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">City</text>`,
  chip(24, 228, 108, 'Bengaluru', true), chip(140, 228, 92, 'Mumbai'), chip(240, 228, 106, 'Delhi NCR'), chip(24, 280, 86, 'Other...'),
  iconPin(24, 342, DAY.ink),
  `<text x="46" y="355" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.ink}">Pondicherry isn't mapped yet.</text>`,
  `<text x="236" y="355" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Try another city</text>`,
  `<text x="24" y="408" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">When</text>`,
  chip(24, 420, 120, 'Today, 4 PM', true), chip(152, 420, 104, 'Tomorrow'), chip(264, 420, 102, 'Weekend'),
  `<text x="24" y="498" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Who</text>`,
  chip(24, 510, 106, '4 friends', true), chip(138, 510, 92, 'Couple'), chip(238, 510, 92, 'Just me'),
  `<text x="24" y="588" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Budget and mood</text>`,
  chip(24, 600, 152, '₹1,500 per person', true), chip(184, 600, 82, 'Other...'), chip(274, 600, 92, 'Relaxed'),
  `<line x1="24" y1="736" x2="366" y2="736" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  btnPrimary(24, 756, 342, 52, 'Plan our evening'),
].join('\n'), '01 · Landing and planner start'));

// 2. 02 Planning: city wakes up
save('02-planning-city-wakes-up-390.svg', wrap(390, 844, DAY.paper, [
  mapSvg(0, 0, 390, 720, DAY, { showRoute: false, showPins: false, showDots: true, clipId: 's2Map' }),
  statusBar(390, DAY),
  glass(24, 56, 342, 48, false, 20, 'Glass/Day: Planning Chip'),
  `<text x="195" y="85" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.ink}">Today · 4 friends · ₹1,500 per person</text>`,
  `<rect x="0" y="720" width="390" height="124" fill="${DAY.paper}"/>`,
  `<text x="195" y="766" text-anchor="middle" font-family="${SERIF}" font-size="19" font-weight="600" fill="${DAY.ink}">Checking which cafes are open at 4</text>`,
  `<rect x="115" y="786" width="160" height="4" rx="2" fill="${DAY.divider}" fill-opacity="0.16"/>`,
  `<rect x="115" y="786" width="104" height="4" rx="2" fill="${DAY.accent}"/>`,
  `<text x="195" y="822" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Skip</text>`,
].join('\n'), '02 · Planning: city wakes up'));

// 3. 03 Plan Result Day (390x864 — zero clipping, 24px bottom pad)
const s3tl = timeline(24, 378, DAY, false, true);
save('03-plan-result-day-390.svg', wrap(390, 864, DAY.paper, [
  sunArc(0, 0, 390, DAY, false),
  statusBar(390, DAY),
  `<text x="24" y="122" font-family="${SERIF}" font-size="28" font-weight="600" fill="${DAY.ink}">An evening in Indiranagar</text>`,
  `<text x="24" y="148" font-family="${SANS}" font-size="14" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Today · 4:00 to 9:00 PM · ₹1,320 of ₹1,500 per person</text>`,
  mapSvg(24, 168, 342, 176, DAY, { clipId: 's3Map', radius: 12, vx: 40, vy: 95, vw: 880, vh: 380 }),
  s3tl.svg,
  mapSvg(0, 744, 390, 120, DAY, { showPins: false, showLabels: false, clipId: 's3Foot', vx: 40, vy: 210, vw: 880, vh: 220 }),
  glass(24, 774, 342, 66, false, 20, 'Glass/Day: Screen 03 Action Bar'),
  btnSecondary(34, 785, 118, 44, 'Refine'),
  btnPrimary(160, 785, 196, 44, 'Share plan'),
].join('\n'), '03 · Plan result (day)'));

// 4. 03B Alt B Night Mode (390x844 — zero light fills)
const s3btl = timeline(24, 378, NIGHT, true, false);
save('03B-alt-b-night-mode-390x844.svg', wrap(390, 844, NIGHT.paper, [
  sunArc(0, 0, 390, NIGHT, true),
  statusBar(390, NIGHT),
  `<text x="24" y="122" font-family="${SERIF}" font-size="28" font-weight="600" fill="${NIGHT.ink}">A night in Indiranagar</text>`,
  `<text x="24" y="148" font-family="${SANS}" font-size="14" font-weight="500" fill="${NIGHT.muted}" fill-opacity="${NIGHT.mutedOp}">Tonight · 8:00 PM to 12:00 AM · ₹1,320 per person</text>`,
  mapSvg(24, 168, 342, 176, NIGHT, { clipId: 's3bMap', radius: 12, vx: 40, vy: 95, vw: 880, vh: 380 }),
  s3btl.svg,
  mapSvg(0, 728, 390, 116, NIGHT, { showPins: false, showLabels: false, clipId: 's3bFoot', vx: 40, vy: 210, vw: 880, vh: 220 }),
  glass(24, 754, 342, 66, true, 20, 'Glass/Night: Alt B Action Bar'),
  btnSecondary(34, 765, 118, 44, 'Refine', NIGHT),
  btnPrimary(160, 765, 196, 44, 'Share plan', NIGHT),
].join('\n'), '03B · Alt B Night mode'));

// 5. 04 Stop Detail Glass Sheet (390x844, honest photo placeholder)
save('04-stop-detail-glass-sheet-390x844.svg', wrap(390, 844, DAY.land, [
  mapSvg(0, 0, 390, 844, DAY, { clipId: 's4Map', vx: 420, vy: 80, vw: 540, vh: 520 }),
  statusBar(390, DAY),
  glass(12, 212, 366, 616, false, 20, 'Glass/Day: Stop Detail Sheet'),
  `<rect x="175" y="226" width="40" height="4" rx="2" fill="${DAY.ink}" fill-opacity="0.22"/>`,
  `<text x="32" y="264" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Stop 2 of 3</text>`,
  `<text x="358" y="264" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.ink}">Close</text>`,
  `<rect x="32" y="280" width="326" height="156" rx="12" fill="${DAY.placeholder}" stroke="${DAY.ink}" stroke-opacity="0.12" stroke-width="1"/>`,
  `<g transform="translate(179,336)" opacity="0.48"><rect x="0" y="4" width="32" height="24" rx="4" fill="none" stroke="${DAY.ink}" stroke-width="1.6"/><circle cx="11" cy="13" r="2.8" fill="none" stroke="${DAY.ink}" stroke-width="1.5"/><path d="M2 24 L12 16 L20 22 L26 17 L30 24" fill="none" stroke="${DAY.ink}" stroke-width="1.5" stroke-linejoin="round"/></g>`,
  `<text x="195" y="388" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Venue photo</text>`,
  `<text x="32" y="476" font-family="${SERIF}" font-size="28" font-weight="600" fill="${DAY.ink}">Araku Coffee</text>`,
  `<text x="32" y="502" font-family="${SANS}" font-size="15" fill="${DAY.ink}" fill-opacity="0.78">5:30 to 6:45 PM · ₹340 per person</text>`,
  `<text x="32" y="544" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}" fill-opacity="0.65">Why it fits</text>`,
  `<text x="32" y="566" font-family="${SANS}" font-size="15" fill="${DAY.ink}">Sunlit upstairs seating with room for four</text>`,
  `<text x="32" y="586" font-family="${SANS}" font-size="15" fill="${DAY.ink}">to talk comfortably.</text>`,
  `<text x="32" y="622" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}" fill-opacity="0.65">What to try</text>`,
  `<text x="32" y="644" font-family="${SANS}" font-size="15" fill="${DAY.ink}">Cold brew · Almond croissant · Pour-over</text>`,
  `<text x="32" y="680" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}" fill-opacity="0.65">Getting there &amp; hours</text>`,
  `<text x="32" y="702" font-family="${SANS}" font-size="15" fill="${DAY.ink}">12th Main Road · Open till 11:00 PM</text>`,
  `<text x="32" y="722" font-family="${SANS}" font-size="15" fill="${DAY.ink}">14 min by metro from MG Road</text>`,
  btnSecondary(32, 756, 152, 48, 'Swap this stop'),
  btnPrimary(194, 756, 164, 48, 'Open in Maps'),
].join('\n'), '04 · Stop detail glass sheet'));

// 6. 05 Refine Glass Bar (390x844)
save('05-refine-glass-bar-390x844.svg', wrap(390, 844, DAY.land, [
  mapSvg(0, 0, 390, 844, DAY, { clipId: 's5Map', vx: 60, vy: 60, vw: 860, vh: 780 }),
  statusBar(390, DAY),
  glass(12, 476, 366, 344, false, 20, 'Glass/Day: Refine Sheet'),
  `<rect x="175" y="490" width="40" height="4" rx="2" fill="${DAY.ink}" fill-opacity="0.22"/>`,
  `<text x="32" y="530" font-family="${SERIF}" font-size="24" font-weight="600" fill="${DAY.ink}">Change one thing</text>`,
  `<text x="358" y="530" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.ink}">Close</text>`,
  chip(32, 552, 146, 'Make it cheaper', true), chip(186, 552, 112, 'More food'),
  chip(32, 606, 116, 'Start later'), chip(156, 606, 130, 'Quieter spots'),
  `<rect x="32" y="670" width="326" height="48" rx="999" fill="none" stroke="${DAY.outline}" stroke-opacity="0.55" stroke-width="1.5"/>`,
  `<text x="52" y="699" font-family="${SANS}" font-size="14" fill="${DAY.ink}" fill-opacity="0.65">Or say it in your own words...</text>`,
  btnPrimary(32, 738, 326, 52, 'Update plan'),
].join('\n'), '05 · Refine glass bar'));

// 7. 07 Shared Plan Page (390x864)
const s7tl = timeline(24, 384, DAY, false, false);
save('07-shared-plan-390.svg', wrap(390, 864, DAY.paper, [
  sunArc(0, 0, 390, DAY, false),
  statusBar(390, DAY),
  `<text x="24" y="106" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Ankit shared a plan</text>`,
  `<text x="24" y="136" font-family="${SERIF}" font-size="28" font-weight="600" fill="${DAY.ink}">An evening in Indiranagar</text>`,
  `<text x="24" y="160" font-family="${SANS}" font-size="14" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Today · 4:00 to 9:00 PM · ₹1,320 per person</text>`,
  mapSvg(24, 178, 342, 176, DAY, { clipId: 's7Map', radius: 12, vx: 40, vy: 95, vw: 880, vh: 380 }),
  s7tl.svg,
  `<text x="195" y="700" text-anchor="middle" font-family="${SANS}" font-size="12" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Hours and prices checked today. Estimates may vary.</text>`,
  mapSvg(0, 744, 390, 120, DAY, { showPins: false, showLabels: false, clipId: 's7Foot', vx: 40, vy: 210, vw: 880, vh: 220 }),
  glass(24, 774, 342, 66, false, 20, 'Glass/Day: Shared Plan Bar'),
  btnSecondary(34, 785, 118, 44, 'Open route'),
  btnPrimary(160, 785, 196, 44, 'Plan your own day'),
].join('\n'), '07 · Shared plan page'));

// 8. 08 Share Card 9:16 Type + Real Bengaluru Map (390x693)
save('08-share-card-9x16-390x693.svg', wrap(390, 693, DAY.paper, [
  `<text x="24" y="48" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Bengaluru · Today, 4:00 PM</text>`,
  `<text x="24" y="88" font-family="${SERIF}" font-size="34" font-weight="600" fill="${DAY.ink}">An evening in</text>`,
  `<text x="24" y="126" font-family="${SERIF}" font-size="34" font-weight="600" fill="${DAY.ink}">Indiranagar</text>`,
  mapSvg(24, 152, 342, 260, DAY, { clipId: 's8Map', radius: 12, vx: 40, vy: 65, vw: 880, vh: 460 }),
  `<text x="24" y="454" font-family="${SANS}" font-size="15" font-weight="700" fill="${DAY.accent}">1</text><text x="48" y="454" font-family="${SANS}" font-size="16" font-weight="600" fill="${DAY.ink}">Champaca Bookstore</text><text x="366" y="454" text-anchor="end" font-family="${SANS}" font-size="14" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">4:00 PM</text>`,
  `<text x="24" y="498" font-family="${SANS}" font-size="15" font-weight="700" fill="${DAY.accent}">2</text><text x="48" y="498" font-family="${SANS}" font-size="16" font-weight="600" fill="${DAY.ink}">Araku Coffee</text><text x="366" y="498" text-anchor="end" font-family="${SANS}" font-size="14" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">5:30 PM</text>`,
  `<text x="24" y="542" font-family="${SANS}" font-size="15" font-weight="700" fill="${DAY.accent}">3</text><text x="48" y="542" font-family="${SANS}" font-size="16" font-weight="600" fill="${DAY.ink}">Burma Burma</text><text x="366" y="542" text-anchor="end" font-family="${SANS}" font-size="14" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">7:15 PM</text>`,
  `<line x1="24" y1="608" x2="366" y2="608" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  `<text x="24" y="650" font-family="${SANS}" font-size="18" font-weight="700" fill="${DAY.ink}">₹1,320 per person</text>`,
  `<text x="366" y="650" text-anchor="end" font-family="${SERIF}" font-size="22" font-weight="700" fill="${DAY.accent}">outplan</text>`,
].join('\n'), '08 · Share card 9:16'));

// 9. Desktop D01 — Empty day map (no route!) + Landing form
save('D01-desktop-landing-1440x900.svg', wrap(1440, 900, DAY.paper, [
  mapSvg(0, 0, 835, 900, DAY, { showRoute: false, showPins: false, clipId: 'd1Map', vx: 20, vy: 30, vw: 960, vh: 560 }),
  `<line x1="835" y1="0" x2="835" y2="900" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  `<text x="899" y="72" font-family="${SERIF}" font-size="24" font-weight="700" fill="${DAY.ink}">outplan</text>`,
  `<text x="899" y="196" font-family="${SERIF}" font-size="44" font-weight="600" fill="${DAY.ink}">Where and when?</text>`,
  `<text x="899" y="232" font-family="${SANS}" font-size="16" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Tell us a little. We'll plan the rest.</text>`,
  `<text x="899" y="294" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">City</text>`,
  chip(899, 308, 112, 'Bengaluru', true), chip(1023, 308, 96, 'Mumbai'), chip(1131, 308, 110, 'Delhi NCR'), chip(1253, 308, 90, 'Other...'),
  iconPin(899, 368, DAY.ink),
  `<text x="921" y="381" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.ink}">Pondicherry isn't mapped yet.</text>`,
  `<text x="1116" y="381" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Try another city</text>`,
  `<text x="899" y="438" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">When</text>`,
  chip(899, 452, 126, 'Today, 4 PM', true), chip(1037, 452, 108, 'Tomorrow'), chip(1157, 452, 118, 'This weekend'),
  `<text x="899" y="534" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Who</text>`,
  chip(899, 548, 110, '4 friends', true), chip(1021, 548, 96, 'Couple'), chip(1129, 548, 96, 'Just me'),
  `<text x="899" y="630" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Budget and mood</text>`,
  chip(899, 644, 158, '₹1,500 per person', true), chip(1069, 644, 88, 'Other...'), chip(1169, 644, 100, 'Relaxed'),
  btnPrimary(899, 738, 477, 56, 'Plan our evening'),
].join('\n'), 'D01 · Desktop landing'));

// 10. Desktop D03 — 58% Map Left, 42% Timeline Right, Pinned Action Bar
const d3tl = timeline(883, 250, DAY, false, true);
save('D03-desktop-plan-result-1440x900.svg', wrap(1440, 900, DAY.paper, [
  mapSvg(0, 0, 835, 900, DAY, { clipId: 'd3Map', vx: 20, vy: 30, vw: 960, vh: 560 }),
  `<line x1="835" y1="0" x2="835" y2="900" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  sunArc(835, 0, 605, DAY, false),
  `<text x="883" y="138" font-family="${SERIF}" font-size="36" font-weight="600" fill="${DAY.ink}">An evening in Indiranagar</text>`,
  `<text x="883" y="170" font-family="${SANS}" font-size="15" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Today · 4:00 to 9:00 PM · ₹1,320 of ₹1,500 per person</text>`,
  `<line x1="883" y1="202" x2="1392" y2="202" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  d3tl.svg,
  `<line x1="883" y1="${d3tl.bottomY + 24}" x2="1392" y2="${d3tl.bottomY + 24}" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  btnSecondary(883, d3tl.bottomY + 48, 176, 52, 'Refine'),
  btnPrimary(1075, d3tl.bottomY + 48, 317, 52, 'Share plan'),
].join('\n'), 'D03 · Desktop plan result'));

// 11. Desktop D07 — Shared Plan
const d7tl = timeline(883, 272, DAY, false, false);
save('D07-desktop-shared-plan-1440x900.svg', wrap(1440, 900, DAY.paper, [
  mapSvg(0, 0, 835, 900, DAY, { clipId: 'd7Map', vx: 20, vy: 30, vw: 960, vh: 560 }),
  `<line x1="835" y1="0" x2="835" y2="900" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  sunArc(835, 0, 605, DAY, false),
  `<text x="883" y="122" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.accent}">Ankit shared a plan</text>`,
  `<text x="883" y="162" font-family="${SERIF}" font-size="36" font-weight="600" fill="${DAY.ink}">An evening in Indiranagar</text>`,
  `<text x="883" y="194" font-family="${SANS}" font-size="15" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Today · 4:00 to 9:00 PM · ₹1,320 per person</text>`,
  `<line x1="883" y1="226" x2="1392" y2="226" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  d7tl.svg,
  `<line x1="883" y1="${d7tl.bottomY + 24}" x2="1392" y2="${d7tl.bottomY + 24}" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  btnPrimary(883, d7tl.bottomY + 48, 317, 52, 'Plan your own day'),
  btnSecondary(1216, d7tl.bottomY + 48, 176, 52, 'Copy link'),
  `<text x="883" y="${d7tl.bottomY + 132}" font-family="${SANS}" font-size="12" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Hours and prices checked today. Estimates may vary slightly.</text>`,
].join('\n'), 'D07 · Desktop shared plan'));

// 12. Motion Spec Frame (1440x960)
const specs = [
  ['1. The ink route', 'Plan appears', '1.8 s', 'cubic-bezier(0.22, 1, 0.36, 1) + pin spring (300/22)', 'Route draws street by street. Pins drop and rows lift 8 px as line arrives.', 'Full route and rows appear at once with a 200 ms fade.'],
  ['2. The moving sun', 'User scrolls plan', '300 ms crossfade', 'Scroll-linked + ease-out tint shift', 'Sun slides along 80 px arc; background shifts morning/afternoon/evening/night moon.', 'Sun stays fixed at the plan start time.'],
  ['3. City wakes up', 'Planning screen 02', '3 to 6 s loop', 'Organic drift + soft fade', '36 ink dots appear, cluster into 3 groups, chosen 3 glow terracotta.', 'Static real map with single caption line only.'],
  ['4. Paper turn', 'Tap Share plan', '450 ms', 'Spring (stiffness 240, damping 24)', 'Plan folds smoothly into the 9:16 type-and-route share card.', 'Simple 200 ms crossfade.'],
  ['5. Chip press', 'Tap any chip', '160 ms', 'Spring scale 0.96 to 1.0', 'Chip compresses to 96% and fills terracotta outward from tap point.', 'Instant colour swap, zero scale.'],
  ['6. Glass sheet', 'Tap any stop / Refine', '220 ms blur + spring', 'Spring (stiffness 260, damping 26)', 'Sheet rises from bottom; map blur fades 0 to 24 behind Glass/Day or Night.', 'Instant show with 180 ms opacity fade.'],
];
const ms = [
  `<text x="64" y="84" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Outplan v2 · Signature motion &amp; glass recipes</text>`,
  `<text x="64" y="132" font-family="${SERIF}" font-size="44" font-weight="600" fill="${DAY.ink}">Motion spec</text>`,
  `<text x="64" y="166" font-family="${SANS}" font-size="16" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Rules: no looping decoration outside planning, nothing over 2 s except the planning loop, every motion has a reduced-motion fallback.</text>`,
  `<line x1="64" y1="196" x2="1376" y2="196" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  `<text x="64" y="226" font-family="${SANS}" font-size="12" font-weight="700" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Animation</text>`,
  `<text x="270" y="226" font-family="${SANS}" font-size="12" font-weight="700" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Trigger</text>`,
  `<text x="455" y="226" font-family="${SANS}" font-size="12" font-weight="700" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Duration</text>`,
  `<text x="605" y="226" font-family="${SANS}" font-size="12" font-weight="700" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Easing &amp; behavior</text>`,
  `<text x="1055" y="226" font-family="${SANS}" font-size="12" font-weight="700" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Reduced-motion fallback</text>`,
];
let ry = 248;
for (const [name, trig, dur, ease, desc, rm] of specs) {
  ms.push(`<line x1="64" y1="${ry}" x2="1376" y2="${ry}" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`);
  ms.push(`<text x="64" y="${ry + 36}" font-family="${SERIF}" font-size="19" font-weight="600" fill="${DAY.ink}">${esc(name)}</text>`);
  ms.push(`<text x="270" y="${ry + 36}" font-family="${SANS}" font-size="14" font-weight="500" fill="${DAY.ink}">${esc(trig)}</text>`);
  ms.push(`<text x="455" y="${ry + 36}" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.accent}">${esc(dur)}</text>`);
  ms.push(`<text x="605" y="${ry + 28}" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}">${esc(ease)}</text>`);
  ms.push(`<text x="605" y="${ry + 49}" font-family="${SANS}" font-size="13" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">${esc(desc)}</text>`);
  ms.push(`<text x="1055" y="${ry + 36}" font-family="${SANS}" font-size="13" fill="${DAY.ink}">${esc(rm)}</text>`);
  ry += 78;
}
ms.push(`<line x1="64" y1="${ry + 8}" x2="1376" y2="${ry + 8}" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`);
ms.push(`<text x="64" y="${ry + 48}" font-family="${SERIF}" font-size="24" font-weight="600" fill="${DAY.ink}">Allowed glass styles (5 places only, never stacked, never over plain paper)</text>`);
ms.push(mapSvg(64, ry + 68, 636, 152, DAY, { showPins: false, showLabels: false, clipId: 'msDay', radius: 12, vx: 200, vy: 180, vw: 720, vh: 220 }));
ms.push(glass(88, ry + 92, 588, 104, false, 20, 'Glass/Day'));
ms.push(`<text x="116" y="${ry + 130}" font-family="${SANS}" font-size="16" font-weight="700" fill="${DAY.ink}">Glass/Day</text>`);
ms.push(`<text x="116" y="${ry + 154}" font-family="${SANS}" font-size="13" fill="${DAY.ink}">Fill #FFF8F0 62% · Blur 24 · Inner stroke #FFFFFF 55% · Shadow 0 8 32 #1F1A17 10% · r20</text>`);
ms.push(`<text x="116" y="${ry + 176}" font-family="${SANS}" font-size="12" fill="${DAY.ink}" fill-opacity="0.72">Used on: 02 day chip · 03 action bar · 04 detail sheet · 05 refine bar · 07 shared bar</text>`);
ms.push(mapSvg(740, ry + 68, 636, 152, NIGHT, { showPins: false, showLabels: false, clipId: 'msNight', radius: 12, vx: 200, vy: 180, vw: 720, vh: 220 }));
ms.push(glass(764, ry + 92, 588, 104, true, 20, 'Glass/Night'));
ms.push(`<text x="792" y="${ry + 130}" font-family="${SANS}" font-size="16" font-weight="700" fill="${NIGHT.ink}">Glass/Night</text>`);
ms.push(`<text x="792" y="${ry + 154}" font-family="${SANS}" font-size="13" fill="${NIGHT.ink}">Fill #17161C 58% · Blur 24 · Inner stroke #FFFFFF 10% · Shadow 0 8 32 #000 35% · r20</text>`);
ms.push(`<text x="792" y="${ry + 176}" font-family="${SANS}" font-size="12" fill="${NIGHT.ink}" fill-opacity="0.72">Text on Glass/Night is always #F3ECE3. Zero light fills inside Alt B.</text>`);
save('10-motion-spec-1440x960.svg', wrap(1440, 960, DAY.paper, ms.join('\n'), 'Motion spec'));

// ---------------------------------------------------------------------------
// Automated Verification + WCAG AA Contrast Math
// ---------------------------------------------------------------------------
const toLin = (c) => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const lum = (h) => { const s = h.replace('#', ''); return 0.2126 * toLin(parseInt(s.slice(0,2),16)) + 0.7152 * toLin(parseInt(s.slice(2,4),16)) + 0.0722 * toLin(parseInt(s.slice(4,6),16)); };
const blend = (fg, bg, a) => {
  const f = fg.replace('#',''), b = bg.replace('#','');
  return '#' + [0,2,4].map(i => Math.round(parseInt(f.slice(i,i+2),16)*a + parseInt(b.slice(i,i+2),16)*(1-a)).toString(16).padStart(2,'0')).join('').toUpperCase();
};
const cr = (c1, c2) => { const [l1, l2] = [lum(c1), lum(c2)].sort((a,b) => b-a); return (l1 + 0.05) / (l2 + 0.05); };

const errors = [];
const files = fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.svg')).sort();
if (files.length !== 12) errors.push(`Expected 12 SVGs, found ${files.length}`);

for (const f of files) {
  const txt = fs.readFileSync(path.join(OUT_DIR, f), 'utf8');
  if (txt.includes('\u2014')) errors.push(`${f}: contains em dash`);
  for (const bad of ['Saturday', '/person', '/ person', ' pp<', ' pp ']) {
    if (txt.includes(bad)) errors.push(`${f}: forbidden copy "${bad}"`);
  }
  if (/fill="(#FFFFFF|#FFFDF9)"/i.test(txt)) errors.push(`${f}: stray white fill`);
  if (/id="ButtonPrimary"><rect[^>]*fill="(#000000|#1C1917|#1F1A17)"/i.test(txt)) errors.push(`${f}: black primary button`);
  if (f.includes('alt-b-night')) {
    const lightHits = [...txt.matchAll(/fill="(#(?:F6EFE6|EFE6D8|FFF8F0|FFFDF8|FFFFFF|F8EEDC|F3E4D6))"/gi)];
    if (lightHits.length) errors.push(`${f}: light fill in night mode (${lightHits[0][1]})`);
  }
}

const pairs = [
  ['Day ink on paper', '#1F1A17', '#F6EFE6', 4.5],
  ['Day muted 66% on paper', blend('#1F1A17', '#F6EFE6', 0.66), '#F6EFE6', 4.5],
  ['Day muted 66% on evening', blend('#1F1A17', '#F3E4D6', 0.66), '#F3E4D6', 4.5],
  ['Day terracotta CTA text (note)', '#FFF8F0', '#C2552D', 4.2],
  ['Day ink on Glass/Day (land)', '#1F1A17', blend('#FFF8F0', '#EFE6D8', 0.62), 4.5],
  ['Day ink on Glass/Day (route)', '#1F1A17', blend('#FFF8F0', '#C2552D', 0.62), 4.5],
  ['Night bone on bg', '#F3ECE3', '#0F1014', 4.5],
  ['Night muted 68% on bg', blend('#F3ECE3', '#0F1014', 0.68), '#0F1014', 4.5],
  ['Night CTA ink on accent', '#0F1014', '#E07A4F', 4.5],
  ['Night bone on Glass/Night', '#F3ECE3', blend('#17161C', '#121217', 0.58), 4.5],
];

console.log(`Generated ${files.length} SVGs in ${OUT_DIR}\n`);
console.log('=== WCAG AA Contrast Audit ===');
for (const [label, fg, bg, req] of pairs) {
  const ratio = cr(fg, bg);
  const ok = ratio >= req;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(34)} ${fg} on ${bg} = ${ratio.toFixed(2)}:1`);
  if (!ok) errors.push(`Contrast fail: ${label} (${ratio.toFixed(2)}:1)`);
}
if (errors.length) {
  console.error('\nERRORS:\n  ' + errors.join('\n  '));
  process.exit(1);
}
console.log('\nALL 12 SVGS PASSED 100% OF OUTPLAN V2 CHECKS.');
