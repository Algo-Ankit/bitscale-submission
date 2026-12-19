import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SVG_DIR = path.join(__dirname, 'figma-frames');
const RENDERS_DIR = path.join(__dirname, 'renders');
fs.mkdirSync(RENDERS_DIR, { recursive: true });

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9234;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function waitForDevtools(retries = 30) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return res.json();
    } catch {}
    await sleep(250);
  }
  throw new Error('Chrome DevTools endpoint did not start');
}

function sendCdp(ws, id, method, params = {}) {
  return new Promise((resolve, reject) => {
    const handler = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id === id) {
        ws.removeEventListener('message', handler);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const chrome = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + path.join(process.env.TEMP || 'C:\\Temp', 'outplan-chrome-cdp'),
  'about:blank',
], { stdio: 'ignore' });

try {
  await waitForDevtools();
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });

  let seq = 1;
  await sendCdp(ws, seq++, 'Page.enable');
  await sendCdp(ws, seq++, 'Runtime.enable');

  const files = fs.readdirSync(SVG_DIR).filter(f => f.endsWith('.svg')).sort();
  const textIssues = [];

  for (const file of files) {
    const svg = fs.readFileSync(path.join(SVG_DIR, file), 'utf8');
    const w = parseInt(svg.match(/width="(\d+)"/)?.[1] || '390', 10);
    const h = parseInt(svg.match(/height="(\d+)"/)?.[1] || '844', 10);

    await sendCdp(ws, seq++, 'Emulation.setDeviceMetricsOverride', {
      width: w, height: h, deviceScaleFactor: 2, mobile: false,
    });

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"/>
      <style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;}svg{display:block;}</style>
      </head><body>${svg}</body></html>`;

    const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
    await sendCdp(ws, seq++, 'Page.navigate', { url: dataUrl });
    await sleep(650);
    await sendCdp(ws, seq++, 'Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });
    await sleep(180);

    // Measure every <text> element's real rendered width & bounds
    const audit = await sendCdp(ws, seq++, 'Runtime.evaluate', {
      expression: `(() => {
        const svg = document.querySelector('svg');
        const W = ${w};
        const bad = [];
        for (const el of svg.querySelectorAll('text')) {
          const b = el.getBBox();
          const ctm = el.getCTM();
          const svgRect = svg.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          const right = r.right - svgRect.left;
          const left = r.left - svgRect.left;
          if (W === 390 && b.width > 342) bad.push({ text: el.textContent, width: +b.width.toFixed(1), reason: 'wider than 342px' });
          if (left < -1 || right > W + 1) bad.push({ text: el.textContent, left: +left.toFixed(1), right: +right.toFixed(1), reason: 'outside frame' });
        }
        return bad;
      })()`,
      returnByValue: true,
    });
    const bad = audit.result.value || [];
    if (bad.length) textIssues.push({ file, bad });

    const shot = await sendCdp(ws, seq++, 'Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: w, height: h, scale: 1 },
    });
    const pngName = file.replace(/\.svg$/, '.png');
    fs.writeFileSync(path.join(RENDERS_DIR, pngName), Buffer.from(shot.data, 'base64'));
    console.log(`Rendered ${pngName} (${w}x${h} @2x)${bad.length ? `  [TEXT WARN: ${bad.length}]` : '  [TEXT OK]'}`);
  }

  ws.close();
  if (textIssues.length) {
    console.error('\nTEXT WIDTH / CLIPPING ISSUES:');
    console.error(JSON.stringify(textIssues, null, 2));
    process.exitCode = 1;
  } else {
    console.log(`\nALL ${files.length} PNG RENDERS COMPLETED WITH ZERO TEXT CLIPPING OR >342PX OVERFLOW.`);
  }
} finally {
  chrome.kill();
}
