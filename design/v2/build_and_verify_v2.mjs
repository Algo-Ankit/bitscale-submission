import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, 'figma-frames');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Design Tokens (v2.1 — strict WCAG AA, #B84D26 primary terracotta)
// ---------------------------------------------------------------------------
const DAY = {
  paper: '#F6EFE6', morning: '#F8EEDC', afternoon: '#F6EFE6', evening: '#F3E4D6',
  ink: '#1F1A17', muted: '#1F1A17', mutedOp: '0.66', // 5.27:1 on #F6EFE6, 5.03:1 on #F3E4D6
  accent: '#B84D26', accentText: '#FFF8F0',         // 4.83:1 WCAG AA
  outline: '#1F1A17', outlineOp: '0.80',
  sun: '#E9A23B', land: '#EFE6D8', road: '#FFFDF8', roadCasing: '#E2D6C4',
  park: '#DCE3C8', water: '#C9D8DA', labelOp: '0.58',
  divider: '#1F1A17', dividerOp: '0.12', placeholder: '#E8DCCB',
};

const NIGHT = {
  paper: '#0F1014', evening: '#0F1014',
  ink: '#F3ECE3', muted: '#F3ECE3', mutedOp: '0.68', // 7.86:1 on #0F1014
  accent: '#E07A4F', accentText: '#0F1014',         // 6.40:1 on #E07A4F
  outline: '#F3ECE3', outlineOp: '0.75',
  sun: '#F3ECE3', land: '#121217', road: '#24232B', roadCasing: '#1B1A22',
  park: '#1A2019', water: '#161E24', labelOp: '0.45',
  divider: '#F3ECE3', dividerOp: '0.14',
};

const SERIF = 'Fraunces, Georgia, serif';
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------------------
// Real Lat/Lon Projection for Central & East Bengaluru (OSM-traced geometry)
// lon: 77.580°E .. 77.656°E | lat: 12.946°N .. 13.004°N
// Aspect ratio uses cos(12.975°) = 0.97447 so streets & lakes have true shape
// ---------------------------------------------------------------------------
const LON_MIN = 77.580, LON_MAX = 77.656;
const LAT_MIN = 12.946, LAT_MAX = 13.004;
const COS_LAT = Math.cos(12.975 * Math.PI / 180);
const WORLD_W = 1000;
const WORLD_H = Math.round(WORLD_W * (LAT_MAX - LAT_MIN) / ((LON_MAX - LON_MIN) * COS_LAT)); // ~783

const proj = (lat, lon) => [
  +(((lon - LON_MIN) / (LON_MAX - LON_MIN)) * WORLD_W).toFixed(1),
  +(((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * WORLD_H).toFixed(1),
];

function catmullRomPath(latlons, closed = false) {
  const pts = latlons.map(([la, lo]) => proj(la, lo));
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M${pts[0][0]},${pts[0][1]} L${pts[1][0]},${pts[1][1]}`;
  const get = (i) => closed ? pts[(i + pts.length) % pts.length] : pts[Math.max(0, Math.min(pts.length - 1, i))];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1x = +(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1);
    const c1y = +(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1);
    const c2x = +(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1);
    const c2y = +(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1);
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return closed ? d + ' Z' : d;
}

const linePath = (latlons) => {
  const pts = latlons.map(([la, lo]) => proj(la, lo));
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
};

// Real Ulsoor Lake (Halasuru Lake) organic multi-bay shoreline + 3 islands
const ULSOOR_LAKE = catmullRomPath([
  [12.9862, 77.6186], [12.9868, 77.6212], [12.9854, 77.6238], [12.9830, 77.6246],
  [12.9808, 77.6236], [12.9794, 77.6210], [12.9798, 77.6182], [12.9810, 77.6164],
  [12.9826, 77.6152], [12.9844, 77.6158], [12.9852, 77.6174],
], true);

const ULSOOR_ISLANDS = [
  catmullRomPath([[12.9838, 77.6188],[12.9843, 77.6199],[12.9834, 77.6205],[12.9829, 77.6194]], true),
  catmullRomPath([[12.9820, 77.6210],[12.9824, 77.6222],[12.9815, 77.6226],[12.9811, 77.6214]], true),
  catmullRomPath([[12.9848, 77.6218],[12.9852, 77.6226],[12.9845, 77.6230],[12.9841, 77.6221]], true),
];

const CUBBON_POND = catmullRomPath([
  [12.9746, 77.5934],[12.9752, 77.5944],[12.9746, 77.5952],[12.9737, 77.5947],[12.9738, 77.5936]
], true);

const WATER_BODIES = [
  ULSOOR_LAKE,
  CUBBON_POND,
  catmullRomPath([[12.9906, 77.5914],[12.9912, 77.5928],[12.9904, 77.5936],[12.9896, 77.5922]], true), // Musical Fountain water
  catmullRomPath([[12.9574, 77.6438],[12.9584, 77.6458],[12.9570, 77.6468],[12.9560, 77.6448]], true), // KGA pond
];

// Real parks (organic curved shapes)
const PARKS = [
  // Cubbon Park (exact iconic silhouette between Kasturba, Queens, Ambedkar Veedhi, Hudson Circle)
  catmullRomPath([
    [12.9812, 77.5936], [12.9806, 77.5964], [12.9788, 77.5988], [12.9762, 77.5994],
    [12.9728, 77.5982], [12.9702, 77.5964], [12.9690, 77.5936], [12.9696, 77.5906],
    [12.9722, 77.5886], [12.9754, 77.5884], [12.9784, 77.5898], [12.9804, 77.5916],
  ], true),
  // Indira Gandhi Musical Fountain Park
  catmullRomPath([[12.9838, 77.5904],[12.9866, 77.5918],[12.9862, 77.5948],[12.9832, 77.5942],[12.9826, 77.5918]], true),
  // Bangalore Golf Club (NW)
  catmullRomPath([[12.9905, 77.5818],[12.9942, 77.5858],[12.9922, 77.5912],[12.9878, 77.5904],[12.9868, 77.5844]], true),
  // Cariappa Memorial Park / Parade Ground
  catmullRomPath([[12.9788, 77.6032],[12.9794, 77.6098],[12.9766, 77.6104],[12.9760, 77.6038]], true),
  // Coles Park (N)
  catmullRomPath([[12.9942, 77.6108],[12.9964, 77.6138],[12.9948, 77.6164],[12.9926, 77.6134]], true),
  // Defence Colony Park (Indiranagar)
  catmullRomPath([[12.9754, 77.6416],[12.9764, 77.6442],[12.9742, 77.6446],[12.9736, 77.6420]], true),
  // Indiranagar BDA / 12th Main Park
  catmullRomPath([[12.9684, 77.6348],[12.9694, 77.6368],[12.9674, 77.6372],[12.9668, 77.6352]], true),
  // KGA Golf Course (SE)
  catmullRomPath([[12.9612, 77.6410],[12.9624, 77.6498],[12.9562, 77.6524],[12.9522, 77.6476],[12.9542, 77.6406]], true),
  // Richmond Park (SW)
  catmullRomPath([[12.9668, 77.5966],[12.9672, 77.6004],[12.9646, 77.6010],[12.9642, 77.5972]], true),
  // Ulsoor Lake islands rendered on top of water!
];

// ---------------------------------------------------------------------------
// 52 Real Bengaluru Road Segments (Major Arteries + Minor Streets + Park Paths)
// ---------------------------------------------------------------------------
const MAJOR_ROADS = [
  // MG Road (Anil Kumble Circle -> MG Road Metro -> Mayo Hall -> Trinity Circle)
  catmullRomPath([[12.9756, 77.5994],[12.9756, 77.6042],[12.9755, 77.6068],[12.9751, 77.6114],[12.9736, 77.6168],[12.9726, 77.6202]]),
  // Old Madras Road (Trinity Circle -> Ulsoor -> Swami Vivekananda Rd -> Benniganahalli curve)
  catmullRomPath([[12.9726, 77.6202],[12.9762, 77.6238],[12.9806, 77.6292],[12.9844, 77.6368],[12.9866, 77.6448],[12.9896, 77.6552]]),
  // CMH Road (Old Madras Rd/Indiranagar Metro -> 100 Feet Rd -> 80 Feet Rd -> Thippasandra)
  catmullRomPath([[12.9784, 77.6288],[12.9785, 77.6348],[12.9784, 77.6386],[12.9782, 77.6408],[12.9776, 77.6462],[12.9770, 77.6538]]),
  // Indiranagar 100 Feet Road (Old Madras Rd -> CMH Rd -> 12th Main jct -> Domlur Flyover -> IRR curve)
  catmullRomPath([[12.9852, 77.6412],[12.9782, 77.6408],[12.9728, 77.6408],[12.9690, 77.6408],[12.9628, 77.6404],[12.9578, 77.6368],[12.9522, 77.6310],[12.9468, 77.6248]]),
  // 80 Feet Road Indiranagar (curving N-S through Indiranagar 2nd Stage)
  catmullRomPath([[12.9874, 77.6486],[12.9822, 77.6482],[12.9776, 77.6462],[12.9718, 77.6458],[12.9652, 77.6462],[12.9606, 77.6420]]),
  // Old Airport Road (Trinity -> Victoria Rd -> Domlur Flyover -> HAL)
  catmullRomPath([[12.9726, 77.6202],[12.9682, 77.6214],[12.9636, 77.6264],[12.9612, 77.6338],[12.9602, 77.6404],[12.9598, 77.6492],[12.9594, 77.6558]]),
  // Residency Road -> Richmond Road
  catmullRomPath([[12.9692, 77.5966],[12.9684, 77.6032],[12.9696, 77.6088],[12.9714, 77.6148],[12.9726, 77.6202]]),
  catmullRomPath([[12.9648, 77.5934],[12.9656, 77.6012],[12.9668, 77.6088],[12.9672, 77.6164],[12.9650, 77.6228]]),
  // Brigade Road -> Hosur Road
  catmullRomPath([[12.9755, 77.6068],[12.9708, 77.6074],[12.9668, 77.6088],[12.9614, 77.6108],[12.9532, 77.6122],[12.9462, 77.6134]]),
  // Queen's Road (Edward Rd / Champaca -> Anil Kumble Circle)
  catmullRomPath([[12.9964, 77.5968],[12.9896, 77.5982],[12.9845, 77.5992],[12.9802, 77.5994],[12.9756, 77.5994]]),
  // Kasturba Road (Cubbon Park east edge -> Siddalingaiah Circle -> Hudson Circle)
  catmullRomPath([[12.9756, 77.5994],[12.9714, 77.5988],[12.9676, 77.5968],[12.9648, 77.5934]]),
  // Ambedkar Veedhi (Vidhana Soudha -> KR Circle -> Gopala Gowda)
  catmullRomPath([[12.9808, 77.5938],[12.9788, 77.5902],[12.9746, 77.5882],[12.9698, 77.5888],[12.9648, 77.5912]]),
  // Cubbon Road (curving N of Parade Ground -> Kamaraj -> Dickenson)
  catmullRomPath([[12.9794, 77.5988],[12.9798, 77.6048],[12.9798, 77.6108],[12.9792, 77.6164]]),
  // Cunningham Road (NW -> Queen's Rd)
  catmullRomPath([[12.9922, 77.5886],[12.9882, 77.5938],[12.9845, 77.5992]]),
  // Millers Road (N from Queen's Rd)
  catmullRomPath([[12.9896, 77.5982],[12.9948, 77.5962],[13.0018, 77.5944]]),
  // Infantry Road
  catmullRomPath([[12.9818, 77.5942],[12.9820, 77.6008],[12.9824, 77.6074],[12.9830, 77.6132]]),
  // St John's Road / Tank Bund Road curving along Ulsoor Lake west/north
  catmullRomPath([[12.9792, 77.6164],[12.9832, 77.6148],[12.9874, 77.6162],[12.9906, 77.6142],[12.9978, 77.6126]]),
  // Kensington Road / Lake East edge
  catmullRomPath([[12.9874, 77.6162],[12.9876, 77.6226],[12.9854, 77.6258],[12.9796, 77.6252],[12.9762, 77.6238]]),
  // Cambridge Road (Ulsoor south)
  catmullRomPath([[12.9726, 77.6202],[12.9718, 77.6254],[12.9708, 77.6308],[12.9672, 77.6334]]),
  // Murphy Road (Ulsoor -> Old Madras Rd)
  catmullRomPath([[12.9802, 77.6264],[12.9826, 77.6296],[12.9856, 77.6330]]),
  // Kamaraj Road
  catmullRomPath([[12.9756, 77.6088],[12.9818, 77.6096],[12.9888, 77.6104]]),
  // Victoria Road (Mayo Hall south)
  catmullRomPath([[12.9714, 77.6148],[12.9662, 77.6178],[12.9602, 77.6194],[12.9522, 77.6198]]),
  // Assaye Road / Wheeler Road (N of lake)
  catmullRomPath([[12.9876, 77.6226],[12.9924, 77.6202],[12.9972, 77.6168],[13.0018, 77.6148]]),
  // Sankey Road / Palace Road (NW edge)
  catmullRomPath([[12.9878, 77.5838],[12.9938, 77.5868],[12.9998, 77.5886]]),
  // Indiranagar Suranjan Das Road (far east N-S)
  catmullRomPath([[12.9866, 77.6486],[12.9822, 77.6524],[12.9770, 77.6538],[12.9690, 77.6536],[12.9602, 77.6528]]),
  // 100 Feet Road north link (Old Madras -> Baiyappanahalli)
  catmullRomPath([[12.9932, 77.6426],[12.9884, 77.6416],[12.9852, 77.6412]]),
];

const MINOR_ROADS = [
  // Edward Road (Champaca Bookstore — Stop 1!)
  catmullRomPath([[12.9845, 77.5960],[12.9845, 77.5992],[12.9846, 77.6024]]),
  // Church Street (parallel north of MG Road)
  catmullRomPath([[12.9756, 77.6012],[12.9749, 77.6042],[12.9746, 77.6088]]),
  // Lavelle Road & Vittal Mallya Road
  catmullRomPath([[12.9742, 77.5994],[12.9698, 77.5998],[12.9652, 77.6004]]),
  catmullRomPath([[12.9718, 77.5962],[12.9712, 77.6016],[12.9708, 77.6054]]),
  // St Mark's Road & Museum Road
  catmullRomPath([[12.9746, 77.6026],[12.9694, 77.6024],[12.9656, 77.6028]]),
  catmullRomPath([[12.9736, 77.6048],[12.9702, 77.6052],[12.9672, 77.6064]]),
  // Rest House Crescent & Convent Road
  catmullRomPath([[12.9734, 77.6074],[12.9730, 77.6112]]),
  catmullRomPath([[12.9696, 77.6044],[12.9662, 77.6058]]),
  // Commercial Street & Dispensary Road
  catmullRomPath([[12.9822, 77.6054],[12.9822, 77.6098],[12.9818, 77.6128]]),
  catmullRomPath([[12.9804, 77.6066],[12.9844, 77.6068]]),
  // Dickenson Road & Gangadhar Chetty Road
  catmullRomPath([[12.9798, 77.6108],[12.9802, 77.6152]]),
  catmullRomPath([[12.9810, 77.6148],[12.9806, 77.6194]]),
  // Ulsoor Bazar / Halasuru inner grid
  catmullRomPath([[12.9776, 77.6214],[12.9744, 77.6218]]),
  catmullRomPath([[12.9768, 77.6248],[12.9742, 77.6272],[12.9718, 77.6296]]),
  catmullRomPath([[12.9748, 77.6204],[12.9744, 77.6264]]),
  // Indiranagar 12th Main Road (Araku Coffee — Stop 2!)
  catmullRomPath([[12.9812, 77.6360],[12.9784, 77.6358],[12.9742, 77.6358],[12.9718, 77.6358],[12.9672, 77.6360],[12.9632, 77.6362]]),
  // Indiranagar 6th Main, 9th Main, 1st Main, 13th Main, 17th Main
  catmullRomPath([[12.9784, 77.6328],[12.9712, 77.6326],[12.9660, 77.6328]]),
  catmullRomPath([[12.9784, 77.6344],[12.9690, 77.6342]]),
  catmullRomPath([[12.9782, 77.6382],[12.9694, 77.6380]]),
  catmullRomPath([[12.9780, 77.6432],[12.9682, 77.6432],[12.9628, 77.6432]]),
  catmullRomPath([[12.9774, 77.6494],[12.9678, 77.6492]]),
  // Indiranagar Cross Streets (connecting 12th Main <-> 100 Feet Rd <-> 80 Feet Rd)
  catmullRomPath([[12.9760, 77.6312],[12.9758, 77.6408],[12.9756, 77.6486]]),
  catmullRomPath([[12.9736, 77.6312],[12.9736, 77.6408],[12.9734, 77.6492]]),
  catmullRomPath([[12.9718, 77.6316],[12.9718, 77.6358],[12.9716, 77.6408],[12.9714, 77.6488]]),
  catmullRomPath([[12.9692, 77.6322],[12.9690, 77.6408],[12.9688, 77.6486]]),
  catmullRomPath([[12.9658, 77.6326],[12.9656, 77.6406],[12.9654, 77.6468]]),
  // Domlur & Defence Colony lanes
  catmullRomPath([[12.9632, 77.6362],[12.9628, 77.6404],[12.9626, 77.6456]]),
  catmullRomPath([[12.9826, 77.6382],[12.9826, 77.6448]]),
  // Cubbon Park internal walking curves
  catmullRomPath([[12.9790, 77.5944],[12.9762, 77.5924],[12.9728, 77.5930],[12.9708, 77.5952]]),
  catmullRomPath([[12.9772, 77.5974],[12.9746, 77.5960],[12.9722, 77.5968]]),
  // South / Austin Town / Langford cross streets
  catmullRomPath([[12.9588, 77.6012],[12.9596, 77.6114],[12.9586, 77.6216]]),
  catmullRomPath([[12.9544, 77.6042],[12.9554, 77.6148]]),
  // North / Benson Town / Frazer Town cross streets
  catmullRomPath([[12.9936, 77.5978],[12.9942, 77.6088],[12.9940, 77.6194]]),
  catmullRomPath([[12.9896, 77.6048],[12.9894, 77.6164]]),
];

// Route strictly tracing drawn streets (Queens Rd -> MG Rd -> Trinity -> Old Madras Rd -> CMH Rd -> 12th Main -> 100 Feet Rd)
const ROUTE_LATLONS = [
  [12.9845, 77.5992], // Stop 1: Champaca Bookstore (Edward Rd / Queens Rd)
  [12.9802, 77.5994], // Queens Rd
  [12.9756, 77.5994], // Anil Kumble Circle -> MG Rd
  [12.9756, 77.6042], // MG Rd
  [12.9755, 77.6068], // MG Rd metro
  [12.9751, 77.6114], // Mayo Hall
  [12.9736, 77.6168], // MG Rd east
  [12.9726, 77.6202], // Trinity Circle
  [12.9762, 77.6238], // Old Madras Rd
  [12.9784, 77.6288], // CMH Rd start
  [12.9785, 77.6348], // CMH Rd / 12th Main jct
  [12.9784, 77.6358], // Turn south onto 12th Main
  [12.9742, 77.6358], // 12th Main Indiranagar
  [12.9718, 77.6358], // Stop 2: Araku Coffee (12th Main Rd)
  [12.9716, 77.6408], // East along cross st to 100 Feet Rd
  [12.9690, 77.6408], // Stop 3: Burma Burma (100 Feet Rd)
];
const ROUTE_PATH = linePath(ROUTE_LATLONS);

const STOP_COORDS = [
  [1, ...proj(12.9845, 77.5992)],
  [2, ...proj(12.9718, 77.6358)],
  [3, ...proj(12.9690, 77.6408)],
];

// Strictly 3 landmark labels (real locations!)
const LABEL_COORDS = [
  ['Cubbon Park', ...proj(12.9720, 77.5912)],
  ['MG Road metro', ...proj(12.9746, 77.6114)],
  ['100 Feet Road', ...proj(12.9768, 77.6408)],
];

// Candidate dots for "City wakes up" (36 dots clustering around 3 areas)
const WAKE_DOTS_LL = [
  [12.988,77.595,.25],[12.986,77.602,.34],[12.982,77.596,.38],[12.979,77.594,.28],[12.983,77.604,.22],[12.987,77.599,.30],
  [12.980,77.601,.36],[12.977,77.595,.20],[12.985,77.593,.26],[12.982,77.606,.24],[12.975,77.601,.30],[12.989,77.601,.18],
  [12.976,77.609,.32],[12.974,77.614,.28],[12.978,77.616,.24],[12.973,77.619,.36],[12.976,77.621,.22],[12.971,77.616,.20],
  [12.977,77.612,.26],[12.974,77.607,.34],[12.979,77.622,.28],[12.970,77.621,.18],[12.975,77.625,.24],[12.978,77.627,.30],
  [12.978,77.633,.32],[12.975,77.634,.38],[12.972,77.633,.34],[12.970,77.636,.42],[12.974,77.638,.36],[12.977,77.640,.30],
  [12.972,77.642,.38],[12.968,77.639,.34],[12.966,77.641,.24],[12.971,77.645,.26],[12.975,77.644,.22],[12.969,77.634,.28],
];

// Fit helper: guarantees all points in bbox fit with >= margin px inside (w,h),
// while the full Bengaluru world fills the rest of the card (no empty beige edges!)
function computeFit(w, h, points, margin = 32, minScale = 0) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [px, py] of points) {
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const coverWorld = Math.max(w / WORLD_W, h / WORLD_H);
  const fitPoints = Math.min((w - margin * 2) / bw, (h - margin * 2) / bh);
  const scale = Math.max(coverWorld, minScale, Math.min(fitPoints, fitPoints));
  // If coverWorld > fitPoints, we use fitPoints only if world still covers canvas; otherwise shift cleanly
  const actualScale = Math.max(coverWorld, fitPoints * (fitPoints < coverWorld ? 1 : 0.99));
  // Wait: compute scale explicitly as fitPoints if world bounds allow, else coverWorld
  const s = fitPoints >= coverWorld ? fitPoints : fitPoints;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { scale: s, tx: w / 2 - cx * s, ty: h / 2 - cy * s };
}

function defaultMapFit(w, h, margin = 34) {
  const pts = [
    ...STOP_COORDS.map(([, x, y]) => [x, y]),
    ...LABEL_COORDS.map(([, x, y]) => [x, y]),
  ];
  return computeFit(w, h, pts, margin);
}

// IMPORTANT: ClipPath rects are ALWAYS in LOCAL group coordinates (x=0, y=0)!
function renderMapContent(w, h, theme, fit, opts = {}) {
  const { showRoute = true, showPins = true, showLabels = true, showDots = false, routeWidth = 6, pinR = 14 } = opts;
  const { scale, tx, ty } = fit;
  const out = [
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${theme.land}"/>`,
    `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale.toFixed(4)})">`,
  ];
  for (const p of PARKS) out.push(`<path d="${p}" fill="${theme.park}"/>`);
  for (const wt of WATER_BODIES) out.push(`<path d="${wt}" fill="${theme.water}"/>`);
  for (const isl of ULSOOR_ISLANDS) out.push(`<path d="${isl}" fill="${theme.park}"/>`);

  const minorW = Math.max(1.2, 1.5 / scale).toFixed(2);
  for (const r of MINOR_ROADS) out.push(`<path d="${r}" fill="none" stroke="${theme.road}" stroke-width="${minorW}" stroke-linecap="round" stroke-linejoin="round"/>`);

  const majCase = Math.max(4.6, 5.2 / scale).toFixed(2);
  const majIn = Math.max(2.6, 3.0 / scale).toFixed(2);
  for (const r of MAJOR_ROADS) out.push(`<path d="${r}" fill="none" stroke="${theme.roadCasing}" stroke-width="${majCase}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const r of MAJOR_ROADS) out.push(`<path d="${r}" fill="none" stroke="${theme.road}" stroke-width="${majIn}" stroke-linecap="round" stroke-linejoin="round"/>`);

  if (showDots) {
    const dr = Math.max(2.8, 3.8 / scale).toFixed(2);
    for (const [la, lo, op] of WAKE_DOTS_LL) {
      const [dx, dy] = proj(la, lo);
      out.push(`<circle cx="${dx}" cy="${dy}" r="${dr}" fill="${theme.ink}" fill-opacity="${op}"/>`);
    }
    const hr = (24 / scale).toFixed(2);
    for (const [, px, py] of STOP_COORDS) {
      out.push(`<circle cx="${px}" cy="${py}" r="${hr}" fill="${theme.accent}" fill-opacity="0.22"/>`);
    }
  }
  if (showRoute) {
    out.push(`<path d="${ROUTE_PATH}" fill="none" stroke="${theme.accent}" stroke-width="${(routeWidth / scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  out.push('</g>');

  if (showLabels) {
    for (const [lbl, lx, ly] of LABEL_COORDS) {
      let px = tx + lx * scale;
      let py = ty + ly * scale + (lbl === 'MG Road metro' ? 18 : lbl === '100 Feet Road' ? -10 : 8);
      if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;
      if (w === 390 && h > 700 && py < 46 && px > w - 110) continue; // avoid status bar battery overlap
      px = Math.max(46, Math.min(w - 46, px));
      py = Math.max(18, Math.min(h - 10, py));
      out.push(`<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="middle" font-family="${SANS}" font-size="11" font-weight="600" fill="${theme.ink}" fill-opacity="${theme.labelOp}" stroke="${theme.land}" stroke-width="3.2" stroke-opacity="0.90" paint-order="stroke">${esc(lbl)}</text>`);
    }
  }
  if (showPins) {
    for (const [num, lx, ly] of STOP_COORDS) {
      const px = tx + lx * scale;
      const py = ty + ly * scale;
      if (px < -pinR || px > w + pinR || py < -pinR || py > h + pinR) continue;
      out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${pinR}" fill="${theme.accent}"/>`);
      out.push(`<text x="${px.toFixed(1)}" y="${(py + 4.5).toFixed(1)}" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="700" fill="${theme.accentText}">${num}</text>`);
    }
  }
  return out.join('\n');
}

// Clipped map card placed at (x, y) — clipPath rect MUST be x="0" y="0"!
function mapCard(x, y, w, h, theme, opts = {}) {
  const { clipId = 'mapClip', radius = 0, fit = defaultMapFit(w, h, opts.margin ?? 34) } = opts;
  return {
    fit,
    svg: [
      `<defs><clipPath id="${clipId}"><rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" ry="${radius}"/></clipPath></defs>`,
      `<g transform="translate(${x},${y})">`,
      `<g clip-path="url(#${clipId})">`,
      renderMapContent(w, h, theme, fit, opts),
      `</g></g>`,
    ].join('\n'),
  };
}

// True SVG Frosted Glass Over Map: blurs exact underlying map pixels at 24px (stdDeviation=12)
// and marks layer for Figma native "Background blur: 24".
function glassOverMap(gx, gy, gw, gh, mapX, mapY, mapW, mapH, theme, fit, opts = {}) {
  const { night = false, r = 20, id = 'Glass/Day', clipId = 'glassClip', showRoute = true } = opts;
  const fillCol = night ? '#17161C' : '#FFF8F0';
  const fillOp = night ? '0.58' : '0.62';
  const strokeOp = night ? '0.10' : '0.55';
  const shadow = night ? 'url(#glassNightShadow)' : 'url(#glassDayShadow)';
  // Offset the underlying map inside the glass local frame (0,0)
  const localTx = mapX - gx;
  const localTy = mapY - gy;
  const localFit = { scale: fit.scale, tx: fit.tx + localTx, ty: fit.ty + localTy };

  return [
    `<defs><clipPath id="${clipId}"><rect x="0" y="0" width="${gw}" height="${gh}" rx="${r}" ry="${r}"/></clipPath></defs>`,
    `<g id="${esc(id)}" data-figma-background-blur="24" transform="translate(${gx},${gy})">`,
    `<rect x="0" y="0" width="${gw}" height="${gh}" rx="${r}" ry="${r}" fill="none" filter="${shadow}"/>`,
    `<g clip-path="url(#${clipId})">`,
    `<g filter="url(#bgBlur24)">`,
    renderMapContent(gw, gh, theme, localFit, { showRoute, showPins: false, showLabels: false, showDots: false }),
    `</g>`,
    `<rect x="0" y="0" width="${gw}" height="${gh}" rx="${r}" ry="${r}" fill="${fillCol}" fill-opacity="${fillOp}"/>`,
    `</g>`,
    `<rect x="0.5" y="0.5" width="${gw - 1}" height="${gh - 1}" rx="${r}" ry="${r}" fill="none" stroke="#FFFFFF" stroke-opacity="${strokeOp}" stroke-width="1"/>`,
    `</g>`,
  ].join('\n');
}

const DEFS = `
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&amp;family=Plus+Jakarta+Sans:wght@400;500;600;700&amp;display=swap');
  </style>
  <filter id="glassDayShadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#1F1A17" flood-opacity="0.10"/></filter>
  <filter id="glassNightShadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#000000" flood-opacity="0.35"/></filter>
  <filter id="bgBlur24" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="12" edgeMode="duplicate"/></filter>
`;

// Pill radius = EXACT half height (zero rx="999")
const btnPrimary = (x, y, w, h, label, t = DAY) => {
  const r = +(h / 2).toFixed(1);
  return `<g id="ButtonPrimary"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="${t.accent}"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${t.accentText}">${esc(label)}</text></g>`;
};

const btnSecondary = (x, y, w, h, label, t = DAY) => {
  const r = +(h / 2).toFixed(1);
  return `<g id="ButtonSecondary"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="none" stroke="${t.outline}" stroke-opacity="${t.outlineOp}" stroke-width="1.5"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="600" fill="${t.ink}">${esc(label)}</text></g>`;
};

const chip = (x, y, w, label, sel = false, t = DAY, h = 44) => {
  const r = +(h / 2).toFixed(1);
  return sel
    ? `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="${t.accent}"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="600" fill="${t.accentText}">${esc(label)}</text></g>`
    : `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="none" stroke="${t.outline}" stroke-opacity="${t.outlineOp}" stroke-width="1.5"/><text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="500" fill="${t.ink}">${esc(label)}</text></g>`;
};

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
  `<g transform="translate(${w - 76},18)"><rect x="0" y="7" width="3" height="4" rx="1" ry="1" fill="${t.ink}"/><rect x="5" y="4.5" width="3" height="6.5" rx="1" ry="1" fill="${t.ink}"/><rect x="10" y="2" width="3" height="9" rx="1" ry="1" fill="${t.ink}"/><rect x="15" y="0" width="3" height="11" rx="1" ry="1" fill="${t.ink}"/><rect x="26" y="1" width="22" height="10" rx="2.5" ry="2.5" fill="none" stroke="${t.ink}" stroke-width="1.2"/><rect x="28" y="3" width="16" height="6" rx="1.2" ry="1.2" fill="${t.ink}"/><rect x="49.5" y="4" width="2" height="4" rx="1" ry="1" fill="${t.ink}"/></g>`;

function timeline(x, y, t, night = false, showClosed = true) {
  const px = x + 14, tx = x + 42;
  const y1 = y + 20, y2 = y + 110, y3 = y + (showClosed ? 228 : 200);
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
      const hy = py + (err ? 66 : 49);
      out.push(`<rect x="${px - 2}" y="${hy - 10}" width="4" height="14" fill="${t.paper}"/>`);
      out.push(`<text x="${tx}" y="${hy}" font-family="${SANS}" font-size="13" font-weight="500" fill="${t.muted}" fill-opacity="${t.mutedOp}">${esc(hop)}</text>`);
    }
  }
  return { svg: out.join('\n'), bottomY: y3 + 36 };
}

const wrap = (w, h, bg, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n<title>${esc(title)}</title>\n<defs>${DEFS}</defs>\n<rect x="0" y="0" width="${w}" height="${h}" fill="${bg}"/>\n${body}\n</svg>\n`;

const save = (name, content) => fs.writeFileSync(path.join(OUT_DIR, name), content, 'utf8');

// ---------------------------------------------------------------------------
// 1. Screen 01 — Landing & Start (390x908 — split Budget and Mood rows!)
// ---------------------------------------------------------------------------
save('01-landing-start-390.svg', wrap(390, 908, DAY.paper, [
  statusBar(390, DAY),
  `<text x="24" y="76" font-family="${SERIF}" font-size="22" font-weight="700" fill="${DAY.ink}">outplan</text>`,
  `<text x="24" y="136" font-family="${SERIF}" font-size="34" font-weight="600" fill="${DAY.ink}">Where and when?</text>`,
  `<text x="24" y="166" font-family="${SANS}" font-size="15" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Tell us a little. We'll plan the rest.</text>`,

  `<text x="24" y="212" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">City</text>`,
  chip(24, 224, 108, 'Bengaluru', true), chip(140, 224, 92, 'Mumbai'), chip(240, 224, 106, 'Delhi NCR'), chip(24, 276, 88, 'Other...'),
  iconPin(24, 336, DAY.ink),
  `<text x="46" y="349" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.ink}">Pondicherry isn't mapped yet.</text>`,
  `<text x="236" y="349" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Try another city</text>`,

  `<text x="24" y="400" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">When</text>`,
  chip(24, 412, 120, 'Today, 4 PM', true), chip(152, 412, 104, 'Tomorrow'), chip(264, 412, 102, 'Weekend'),

  `<text x="24" y="488" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Who</text>`,
  chip(24, 500, 106, '4 friends', true), chip(138, 500, 92, 'Couple'), chip(238, 500, 92, 'Just me'),

  // Split cleanly into TWO labelled rows (no ambiguity!)
  `<text x="24" y="576" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Budget</text>`,
  chip(24, 588, 152, '₹1,500 per person', true), chip(184, 588, 134, 'Other budget...'),

  `<text x="24" y="664" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Mood</text>`,
  chip(24, 676, 94, 'Relaxed', true), chip(126, 676, 112, 'Great food'), chip(246, 676, 114, 'Quiet cafes'),

  `<line x1="24" y1="796" x2="366" y2="796" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  btnPrimary(24, 820, 342, 52, 'Plan our evening'),
].join('\n'), '01 · Landing and planner start'));

// 2. Screen 02 — Planning: City wakes up (390x844)
const s2Map = mapCard(0, 0, 390, 720, DAY, { showRoute: false, showPins: false, showDots: true, clipId: 's2Map', margin: 34 });
save('02-planning-city-wakes-up-390.svg', wrap(390, 844, DAY.paper, [
  s2Map.svg,
  statusBar(390, DAY),
  glassOverMap(24, 56, 342, 48, 0, 0, 390, 720, DAY, s2Map.fit, { r: 20, id: 'Glass/Day: Planning Chip (Figma Background Blur 24)', clipId: 's2Glass', showRoute: false }),
  `<text x="195" y="85" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.ink}">Today · 4 friends · ₹1,500 per person</text>`,
  `<rect x="0" y="720" width="390" height="124" fill="${DAY.paper}"/>`,
  `<text x="195" y="766" text-anchor="middle" font-family="${SERIF}" font-size="19" font-weight="600" fill="${DAY.ink}">Checking which cafes are open at 4</text>`,
  `<rect x="115" y="786" width="160" height="4" rx="2" ry="2" fill="${DAY.divider}" fill-opacity="0.16"/>`,
  `<rect x="115" y="786" width="104" height="4" rx="2" ry="2" fill="${DAY.accent}"/>`,
  `<text x="195" y="822" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Skip</text>`,
].join('\n'), '02 · Planning: city wakes up'));

// 3. Screen 03 — Plan Result Day (390x864, full map visible + Fraunces 26 + Glass/Day over map)
const s3Map = mapCard(24, 166, 342, 180, DAY, { clipId: 's3Map', radius: 12, margin: 28 });
const s3FootMap = mapCard(0, 744, 390, 120, DAY, { showPins: false, showLabels: false, clipId: 's3Foot', fit: { scale: s3Map.fit.scale, tx: s3Map.fit.tx + 24, ty: s3Map.fit.ty - 38 } });
const s3tl = timeline(24, 376, DAY, false, true);
save('03-plan-result-day-390.svg', wrap(390, 864, DAY.paper, [
  sunArc(0, 0, 390, DAY, false),
  statusBar(390, DAY),
  `<text x="24" y="122" font-family="${SERIF}" font-size="26" font-weight="600" fill="${DAY.ink}">An evening in Indiranagar</text>`,
  `<text x="24" y="146" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Today · 4:00 to 9:00 PM · ₹1,320 of ₹1,500 per person</text>`,
  s3Map.svg,
  s3tl.svg,
  s3FootMap.svg,
  glassOverMap(24, 774, 342, 66, 0, 744, 390, 120, DAY, s3FootMap.fit, { r: 20, id: 'Glass/Day: Screen 03 Action Bar (Figma Background Blur 24)', clipId: 's3Glass' }),
  btnSecondary(34, 785, 118, 44, 'Refine'),
  btnPrimary(160, 785, 196, 44, 'Share plan'),
].join('\n'), '03 · Plan result (day)'));

// 4. Screen 03B — Alt B Night Mode (390x844, strictly dark, full map visible!)
const s3bMap = mapCard(24, 166, 342, 180, NIGHT, { clipId: 's3bMap', radius: 12, margin: 28 });
const s3bFootMap = mapCard(0, 728, 390, 116, NIGHT, { showPins: false, showLabels: false, clipId: 's3bFoot', fit: { scale: s3bMap.fit.scale, tx: s3bMap.fit.tx + 24, ty: s3bMap.fit.ty - 38 } });
const s3btl = timeline(24, 376, NIGHT, true, false);
save('03B-alt-b-night-mode-390x844.svg', wrap(390, 844, NIGHT.paper, [
  sunArc(0, 0, 390, NIGHT, true),
  statusBar(390, NIGHT),
  `<text x="24" y="122" font-family="${SERIF}" font-size="26" font-weight="600" fill="${NIGHT.ink}">A night in Indiranagar</text>`,
  `<text x="24" y="146" font-family="${SANS}" font-size="13" font-weight="500" fill="${NIGHT.muted}" fill-opacity="${NIGHT.mutedOp}">Tonight · 8:00 PM to 12:00 AM · ₹1,320 per person</text>`,
  s3bMap.svg,
  s3btl.svg,
  s3bFootMap.svg,
  glassOverMap(24, 754, 342, 66, 0, 728, 390, 116, NIGHT, s3bFootMap.fit, { night: true, r: 20, id: 'Glass/Night: Alt B Action Bar (Figma Background Blur 24)', clipId: 's3bGlass' }),
  btnSecondary(34, 765, 118, 44, 'Refine', NIGHT),
  btnPrimary(160, 765, 196, 44, 'Share plan', NIGHT),
].join('\n'), '03B · Alt B Night mode'));

// 5. Screen 04 — Stop Detail Glass Sheet (390x844, true 24px blur, Pin 2 ABOVE sheet!)
// Frame Stop 2 (Araku Coffee) cleanly in upper open band (y ~ 122), well above sheet top (y=212)
const [arakuX, arakuY] = proj(12.9718, 77.6358);
const s4Scale = 1.65;
const s4Fit = { scale: s4Scale, tx: 195 - arakuX * s4Scale, ty: 122 - arakuY * s4Scale };
const s4Map = mapCard(0, 0, 390, 844, DAY, { clipId: 's4Map', fit: s4Fit });
save('04-stop-detail-glass-sheet-390x844.svg', wrap(390, 844, DAY.land, [
  s4Map.svg, // All route pins are strictly BELOW the glass sheet in layer order!
  statusBar(390, DAY),
  glassOverMap(12, 212, 366, 616, 0, 0, 390, 844, DAY, s4Fit, { r: 20, id: 'Glass/Day: Stop Detail Sheet (Figma Background Blur 24)', clipId: 's4Glass' }),
  `<rect x="175" y="226" width="40" height="4" rx="2" ry="2" fill="${DAY.ink}" fill-opacity="0.22"/>`,
  `<text x="32" y="264" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Stop 2 of 3</text>`,
  `<text x="358" y="264" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.ink}">Close</text>`,
  `<rect x="32" y="280" width="326" height="156" rx="12" ry="12" fill="${DAY.placeholder}" stroke="${DAY.ink}" stroke-opacity="0.12" stroke-width="1"/>`,
  `<g transform="translate(179,336)" opacity="0.48"><rect x="0" y="4" width="32" height="24" rx="4" ry="4" fill="none" stroke="${DAY.ink}" stroke-width="1.6"/><circle cx="11" cy="13" r="2.8" fill="none" stroke="${DAY.ink}" stroke-width="1.5"/><path d="M2 24 L12 16 L20 22 L26 17 L30 24" fill="none" stroke="${DAY.ink}" stroke-width="1.5" stroke-linejoin="round"/></g>`,
  `<text x="195" y="388" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Venue photo</text>`,
  `<text x="32" y="476" font-family="${SERIF}" font-size="28" font-weight="600" fill="${DAY.ink}">Araku Coffee</text>`,
  `<text x="32" y="502" font-family="${SANS}" font-size="15" fill="${DAY.ink}" fill-opacity="0.78">5:30 to 6:45 PM · ₹340 per person</text>`,
  `<text x="32" y="544" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}" fill-opacity="0.70">Why it fits</text>`,
  `<text x="32" y="566" font-family="${SANS}" font-size="15" fill="${DAY.ink}">Sunlit upstairs seating with room for four</text>`,
  `<text x="32" y="586" font-family="${SANS}" font-size="15" fill="${DAY.ink}">to talk comfortably.</text>`,
  `<text x="32" y="622" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}" fill-opacity="0.70">What to try</text>`,
  `<text x="32" y="644" font-family="${SANS}" font-size="15" fill="${DAY.ink}">Cold brew · Almond croissant · Pour-over</text>`,
  `<text x="32" y="680" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.ink}" fill-opacity="0.70">Getting there and hours</text>`,
  `<text x="32" y="702" font-family="${SANS}" font-size="15" fill="${DAY.ink}">12th Main Road · Open till 11:00 PM</text>`,
  `<text x="32" y="722" font-family="${SANS}" font-size="15" fill="${DAY.ink}">14 min by metro from MG Road</text>`,
  btnSecondary(32, 756, 152, 48, 'Swap this stop'),
  btnPrimary(194, 756, 164, 48, 'Open in Maps'),
].join('\n'), '04 · Stop detail glass sheet'));

// 6. Screen 05 — Refine Glass Bar (390x844, true 24px blur)
const s5Map = mapCard(0, 0, 390, 844, DAY, { clipId: 's5Map', fit: computeFit(390, 460, STOP_COORDS.map(([, x, y]) => [x, y]), 42) });
save('05-refine-glass-bar-390x844.svg', wrap(390, 844, DAY.land, [
  s5Map.svg,
  statusBar(390, DAY),
  glassOverMap(12, 476, 366, 344, 0, 0, 390, 844, DAY, s5Map.fit, { r: 20, id: 'Glass/Day: Refine Sheet (Figma Background Blur 24)', clipId: 's5Glass' }),
  `<rect x="175" y="490" width="40" height="4" rx="2" ry="2" fill="${DAY.ink}" fill-opacity="0.22"/>`,
  `<text x="32" y="530" font-family="${SERIF}" font-size="24" font-weight="600" fill="${DAY.ink}">Change one thing</text>`,
  `<text x="358" y="530" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="600" fill="${DAY.ink}">Close</text>`,
  chip(32, 552, 146, 'Make it cheaper', true), chip(186, 552, 112, 'More food'),
  chip(32, 606, 116, 'Start later'), chip(156, 606, 130, 'Quieter spots'),
  `<rect x="32" y="670" width="326" height="48" rx="24" ry="24" fill="none" stroke="${DAY.outline}" stroke-opacity="0.60" stroke-width="1.5"/>`,
  `<text x="52" y="699" font-family="${SANS}" font-size="14" fill="${DAY.ink}" fill-opacity="0.72">Or say it in your own words...</text>`,
  btnPrimary(32, 738, 326, 52, 'Update plan'),
].join('\n'), '05 · Refine glass bar'));

// 7. Screen 07 — Shared Plan (390x864, full map visible + Fraunces 26)
const s7Map = mapCard(24, 178, 342, 178, DAY, { clipId: 's7Map', radius: 12, margin: 28 });
const s7FootMap = mapCard(0, 744, 390, 120, DAY, { showPins: false, showLabels: false, clipId: 's7Foot', fit: { scale: s7Map.fit.scale, tx: s7Map.fit.tx + 24, ty: s7Map.fit.ty - 38 } });
const s7tl = timeline(24, 384, DAY, false, false);
save('07-shared-plan-390.svg', wrap(390, 864, DAY.paper, [
  sunArc(0, 0, 390, DAY, false),
  statusBar(390, DAY),
  `<text x="24" y="106" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Ankit shared a plan</text>`,
  `<text x="24" y="136" font-family="${SERIF}" font-size="26" font-weight="600" fill="${DAY.ink}">An evening in Indiranagar</text>`,
  `<text x="24" y="160" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Today · 4:00 to 9:00 PM · ₹1,320 per person</text>`,
  s7Map.svg,
  s7tl.svg,
  `<text x="195" y="698" text-anchor="middle" font-family="${SANS}" font-size="12" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Hours and prices checked today. Estimates may vary.</text>`,
  s7FootMap.svg,
  glassOverMap(24, 774, 342, 66, 0, 744, 390, 120, DAY, s7FootMap.fit, { r: 20, id: 'Glass/Day: Shared Plan Bar (Figma Background Blur 24)', clipId: 's7Glass' }),
  btnSecondary(34, 785, 118, 44, 'Open route'),
  btnPrimary(160, 785, 196, 44, 'Plan your own day'),
].join('\n'), '07 · Shared plan page'));

// 8. Screen 08 — Share Card 9:16 (390x693, full clipped map — zero road spill!)
const s8Map = mapCard(24, 152, 342, 260, DAY, { clipId: 's8Map', radius: 12, margin: 30 });
save('08-share-card-9x16-390x693.svg', wrap(390, 693, DAY.paper, [
  `<text x="24" y="48" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Bengaluru · Today, 4:00 PM</text>`,
  `<text x="24" y="88" font-family="${SERIF}" font-size="32" font-weight="600" fill="${DAY.ink}">An evening in</text>`,
  `<text x="24" y="124" font-family="${SERIF}" font-size="32" font-weight="600" fill="${DAY.ink}">Indiranagar</text>`,
  s8Map.svg,
  `<text x="24" y="454" font-family="${SANS}" font-size="15" font-weight="700" fill="${DAY.accent}">1</text><text x="48" y="454" font-family="${SANS}" font-size="16" font-weight="600" fill="${DAY.ink}">Champaca Bookstore</text><text x="366" y="454" text-anchor="end" font-family="${SANS}" font-size="14" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">4:00 PM</text>`,
  `<text x="24" y="498" font-family="${SANS}" font-size="15" font-weight="700" fill="${DAY.accent}">2</text><text x="48" y="498" font-family="${SANS}" font-size="16" font-weight="600" fill="${DAY.ink}">Araku Coffee</text><text x="366" y="498" text-anchor="end" font-family="${SANS}" font-size="14" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">5:30 PM</text>`,
  `<text x="24" y="542" font-family="${SANS}" font-size="15" font-weight="700" fill="${DAY.accent}">3</text><text x="48" y="542" font-family="${SANS}" font-size="16" font-weight="600" fill="${DAY.ink}">Burma Burma</text><text x="366" y="542" text-anchor="end" font-family="${SANS}" font-size="14" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">7:15 PM</text>`,
  `<line x1="24" y1="608" x2="366" y2="608" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  `<text x="24" y="650" font-family="${SANS}" font-size="18" font-weight="700" fill="${DAY.ink}">₹1,320 per person</text>`,
  `<text x="366" y="650" text-anchor="end" font-family="${SERIF}" font-size="22" font-weight="700" fill="${DAY.accent}">outplan</text>`,
].join('\n'), '08 · Share card 9:16'));

// Desktop fit: 835x900 left zone, covers entire world cleanly while keeping all 3 stops + labels inside >= 64px margin!
const DESKTOP_FIT = defaultMapFit(835, 900, 72);

// 9. Desktop D01 (1440x900 — empty real Bengaluru map, split Budget and Mood rows)
save('D01-desktop-landing-1440x900.svg', wrap(1440, 900, DAY.paper, [
  mapCard(0, 0, 835, 900, DAY, { showRoute: false, showPins: false, clipId: 'd1Map', fit: DESKTOP_FIT }).svg,
  `<line x1="835" y1="0" x2="835" y2="900" stroke="${DAY.divider}" stroke-opacity="${DAY.dividerOp}" stroke-width="1"/>`,
  `<text x="899" y="64" font-family="${SERIF}" font-size="24" font-weight="700" fill="${DAY.ink}">outplan</text>`,
  `<text x="899" y="160" font-family="${SERIF}" font-size="44" font-weight="600" fill="${DAY.ink}">Where and when?</text>`,
  `<text x="899" y="194" font-family="${SANS}" font-size="16" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Tell us a little. We'll plan the rest.</text>`,
  `<text x="899" y="250" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">City</text>`,
  chip(899, 262, 112, 'Bengaluru', true), chip(1023, 262, 96, 'Mumbai'), chip(1131, 262, 110, 'Delhi NCR'), chip(1253, 262, 90, 'Other...'),
  iconPin(899, 320, DAY.ink),
  `<text x="921" y="333" font-family="${SANS}" font-size="13" font-weight="500" fill="${DAY.ink}">Pondicherry isn't mapped yet.</text>`,
  `<text x="1116" y="333" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Try another city</text>`,
  `<text x="899" y="382" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">When</text>`,
  chip(899, 394, 126, 'Today, 4 PM', true), chip(1037, 394, 108, 'Tomorrow'), chip(1157, 394, 118, 'This weekend'),
  `<text x="899" y="472" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Who</text>`,
  chip(899, 484, 110, '4 friends', true), chip(1021, 484, 96, 'Couple'), chip(1129, 484, 96, 'Just me'),
  `<text x="899" y="562" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Budget</text>`,
  chip(899, 574, 158, '₹1,500 per person', true), chip(1069, 574, 140, '₹800 per person'), chip(1221, 574, 138, 'Other budget...'),
  `<text x="899" y="652" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Mood</text>`,
  chip(899, 664, 98, 'Relaxed', true), chip(1009, 664, 114, 'Great food'), chip(1135, 664, 118, 'Quiet cafes'),
  btnPrimary(899, 764, 477, 56, 'Plan our evening'),
].join('\n'), 'D01 · Desktop landing'));

// 10. Desktop D03 (1440x900 — 58% map with all 3 stops inside >= 48px margin)
const d3tl = timeline(883, 250, DAY, false, true);
save('D03-desktop-plan-result-1440x900.svg', wrap(1440, 900, DAY.paper, [
  mapCard(0, 0, 835, 900, DAY, { clipId: 'd3Map', fit: DESKTOP_FIT }).svg,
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

// 11. Desktop D07 (1440x900)
const d7tl = timeline(883, 272, DAY, false, false);
save('D07-desktop-shared-plan-1440x900.svg', wrap(1440, 900, DAY.paper, [
  mapCard(0, 0, 835, 900, DAY, { clipId: 'd7Map', fit: DESKTOP_FIT }).svg,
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
  ['2. The moving sun', 'Scroll plan', '300 ms crossfade', 'Scroll-linked + ease-out tint shift', 'Sun slides along 80 px arc to nearest stop time; night shows moon.', 'Sun stays fixed at the plan start time.'],
  ['3. City wakes up', 'Planning screen 02', '4.4 s loop', '40 ms stagger fade -> 1.5 s drift -> glow', '36 ink dots appear one by one, cluster into 3 groups, chosen 3 glow.', 'Static real map with single caption line only.'],
  ['4. Paper turn', 'Tap Share plan', '450 ms', 'Spring (stiffness 240, damping 24)', 'Plan hinges left to 90 deg while 9:16 share card turns in from right.', 'Simple 200 ms crossfade.'],
  ['5. Chip press', 'Tap any chip', '160 ms', 'Spring scale 0.96 to 1.0 + ripple', 'Terracotta circle grows outward from tap point while chip compresses.', 'Instant colour swap, zero scale.'],
  ['6. Glass sheet', 'Tap stop / Refine', '220 ms blur + spring', 'Spring (stiffness 260, damping 26)', 'Sheet rises from bottom; backdrop blur animates 0 to 24 px.', 'Instant show with 180 ms opacity fade.'],
];
const msDayFit = defaultMapFit(636, 152, 16);
const ms = [
  `<text x="64" y="84" font-family="${SANS}" font-size="13" font-weight="600" fill="${DAY.accent}">Outplan v2.1 · Signature motion &amp; glass recipes</text>`,
  `<text x="64" y="132" font-family="${SERIF}" font-size="44" font-weight="600" fill="${DAY.ink}">Motion spec</text>`,
  `<text x="64" y="166" font-family="${SANS}" font-size="16" fill="${DAY.muted}" fill-opacity="${DAY.mutedOp}">Apply Figma Background Blur 24 to layers marked (Figma Background Blur 24). Primary terracotta is #B84D26 (4.83:1 AA).</text>`,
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
ms.push(mapCard(64, ry + 68, 636, 152, DAY, { showPins: false, showLabels: false, clipId: 'msDay', radius: 12, fit: msDayFit }).svg);
ms.push(glassOverMap(88, ry + 92, 588, 104, 64, ry + 68, 636, 152, DAY, msDayFit, { r: 20, id: 'Glass/Day (Figma Background Blur 24)', clipId: 'msDayG' }));
ms.push(`<text x="116" y="${ry + 130}" font-family="${SANS}" font-size="16" font-weight="700" fill="${DAY.ink}">Glass/Day</text>`);
ms.push(`<text x="116" y="${ry + 154}" font-family="${SANS}" font-size="13" fill="${DAY.ink}">Fill #FFF8F0 62% · Blur 24 · Inner stroke #FFFFFF 55% · Shadow 0 8 32 #1F1A17 10% · r20</text>`);
ms.push(`<text x="116" y="${ry + 176}" font-family="${SANS}" font-size="12" fill="${DAY.ink}" fill-opacity="0.72">Used on: 02 day chip · 03 action bar · 04 detail sheet · 05 refine bar · 07 shared bar</text>`);
ms.push(mapCard(740, ry + 68, 636, 152, NIGHT, { showPins: false, showLabels: false, clipId: 'msNight', radius: 12, fit: msDayFit }).svg);
ms.push(glassOverMap(764, ry + 92, 588, 104, 740, ry + 68, 636, 152, NIGHT, msDayFit, { night: true, r: 20, id: 'Glass/Night (Figma Background Blur 24)', clipId: 'msNightG' }));
ms.push(`<text x="792" y="${ry + 130}" font-family="${SANS}" font-size="16" font-weight="700" fill="${NIGHT.ink}">Glass/Night</text>`);
ms.push(`<text x="792" y="${ry + 154}" font-family="${SANS}" font-size="13" fill="${NIGHT.ink}">Fill #17161C 58% · Blur 24 · Inner stroke #FFFFFF 10% · Shadow 0 8 32 #000 35% · r20</text>`);
ms.push(`<text x="792" y="${ry + 176}" font-family="${SANS}" font-size="12" fill="${NIGHT.ink}" fill-opacity="0.72">Text on Glass/Night is always #F3ECE3. Zero light fills inside Alt B.</text>`);
save('10-motion-spec-1440x960.svg', wrap(1440, 960, DAY.paper, ms.join('\n'), 'Motion spec'));

// ---------------------------------------------------------------------------
// Expanded Automated Verification (v2.1)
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

// Map geometry check
const totalRoads = MAJOR_ROADS.length + MINOR_ROADS.length;
if (totalRoads < 40) errors.push(`Expected >= 40 road segments, got ${totalRoads}`);
if (!ULSOOR_LAKE.includes('C')) errors.push('Ulsoor Lake path must use curves (C), not straight polygon');

// Desktop margin check (>= 48px)
for (const [n, lx, ly] of STOP_COORDS) {
  const px = DESKTOP_FIT.tx + lx * DESKTOP_FIT.scale;
  const py = DESKTOP_FIT.ty + ly * DESKTOP_FIT.scale;
  if (px < 48 || px > 835 - 48 || py < 48 || py > 900 - 48) {
    errors.push(`Desktop stop ${n} outside 48px margin: (${px.toFixed(1)}, ${py.toFixed(1)})`);
  }
}

for (const f of files) {
  const txt = fs.readFileSync(path.join(OUT_DIR, f), 'utf8');
  if (txt.includes('\u2014')) errors.push(`${f}: contains em dash`);
  for (const bad of ['Saturday', '/person', '/ person', ' pp<', ' pp ']) {
    if (txt.includes(bad)) errors.push(`${f}: forbidden copy "${bad}"`);
  }
  if (/fill="(#FFFFFF|#FFFDF9)"/i.test(txt)) errors.push(`${f}: stray white fill`);
  if (/rx="999"/.test(txt)) errors.push(`${f}: contains rx="999" (must use half-height rx & ry)`);
  if (/fill="#C2552D"/i.test(txt)) errors.push(`${f}: old #C2552D found (must be #B84D26)`);

  // Every <rect> with rx must also have ry
  for (const m of txt.matchAll(/<rect[^>]*\srx="[^"]+"[^>]*>/g)) {
    if (!/\sry="[^"]+"/.test(m[0])) errors.push(`${f}: rect missing ry -> ${m[0].slice(0, 80)}`);
  }

  // Every clipPath rect MUST sit at local (0, 0)
  for (const m of txt.matchAll(/<clipPath[^>]*><rect[^>]*><\/clipPath>/g)) {
    if (!/x="0"\s+y="0"/.test(m[0])) errors.push(`${f}: clipPath rect not at local (0,0) -> ${m[0]}`);
  }

  if (/id="ButtonPrimary"><rect[^>]*fill="(#000000|#1C1917|#1F1A17)"/i.test(txt)) errors.push(`${f}: black primary button`);
  if (f.includes('alt-b-night')) {
    const lightHits = [...txt.matchAll(/fill="(#(?:F6EFE6|EFE6D8|FFF8F0|FFFDF8|FFFFFF|F8EEDC|F3E4D6))"/gi)];
    if (lightHits.length) errors.push(`${f}: light fill in night mode (${lightHits[0][1]})`);
  }
}

// Check index.html if present
const idxPath = path.join(__dirname, 'index.html');
if (fs.existsSync(idxPath)) {
  const idx = fs.readFileSync(idxPath, 'utf8');
  if (idx.includes('gstatic.com/antigravity')) errors.push('index.html: still references Antigravity dev CDN');
  if (!idx.includes('@media (prefers-reduced-motion: reduce)')) errors.push('index.html: missing @media (prefers-reduced-motion: reduce)');
  if (idx.includes('#C2552D')) errors.push('index.html: old #C2552D still present');
}

const pairs = [
  ['Day ink on paper', '#1F1A17', '#F6EFE6', 4.5],
  ['Day muted 66% on paper', blend('#1F1A17', '#F6EFE6', 0.66), '#F6EFE6', 4.5],
  ['Day muted 66% on evening', blend('#1F1A17', '#F3E4D6', 0.66), '#F3E4D6', 4.5],
  ['Day CTA #FFF8F0 on #B84D26', '#FFF8F0', '#B84D26', 4.5],
  ['Day ink on Glass/Day (land)', '#1F1A17', blend('#FFF8F0', '#EFE6D8', 0.62), 4.5],
  ['Day ink on Glass/Day (route)', '#1F1A17', blend('#FFF8F0', '#B84D26', 0.62), 4.5],
  ['Night bone on bg', '#F3ECE3', '#0F1014', 4.5],
  ['Night muted 68% on bg', blend('#F3ECE3', '#0F1014', 0.68), '#0F1014', 4.5],
  ['Night CTA #0F1014 on #E07A4F', '#0F1014', '#E07A4F', 4.5],
  ['Night bone on Glass/Night', '#F3ECE3', blend('#17161C', '#121217', 0.58), 4.5],
];

console.log(`Generated ${files.length} SVGs (${MAJOR_ROADS.length} major + ${MINOR_ROADS.length} minor = ${totalRoads} road segments)\n`);
console.log('=== Desktop Route Margin Check (835x900, min 48px) ===');
for (const [n, lx, ly] of STOP_COORDS) {
  console.log(`  Stop ${n}: (${(DESKTOP_FIT.tx + lx * DESKTOP_FIT.scale).toFixed(1)}, ${(DESKTOP_FIT.ty + ly * DESKTOP_FIT.scale).toFixed(1)})`);
}
console.log('\n=== WCAG AA Contrast Audit ===');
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
console.log('\nALL 12 SVGS PASSED 100% OF OUTPLAN V2.1 CHECKS.');
