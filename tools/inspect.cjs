// Inspect the built game and the captured frames without a human looking at them: DOM geometry,
// body transforms and a coarse ASCII/luminance reading of each screenshot. Run after capture.
const { execSync } = require('node:child_process');
const { join } = require('node:path');
const { readFileSync } = require('node:fs');

function loadPlaywright() {
  const root = (() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })();
  for (const c of ['playwright', root && join(root, '@playwright/test/node_modules/playwright'), root && join(root, 'playwright')].filter(Boolean)) {
    try { return require(c); } catch { /* next */ }
  }
  throw new Error('playwright not found');
}
const { chromium } = loadPlaywright();

const shots = [
  ['1-yard', '?shot=cover'],
  ['2-collapse', '?shot=collapse'],
  ['3-title', '?shot=title'],
  ['4-stress', '?shot=stress'],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [name, query] of shots) {
    await page.goto(`http://127.0.0.1:8099/${query}`);
    await page.waitForFunction('window.__scraplineReady === true');
    const info = await page.evaluate(() => {
      const g = window.scrapline;
      const boxes = {};
      for (const id of ['topbar', 'title-inner', 'toolbar', 'objective-card', 'complete', 'title']) {
        const el = document.getElementById(id);
        if (el === null) continue;
        const r = el.getBoundingClientRect();
        boxes[id] = {
          x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          visible: getComputedStyle(el).display !== 'none' && getComputedStyle(el).opacity !== '0',
        };
      }
      const parts = [...document.querySelectorAll('.part')].map((el) => {
        const r = el.getBoundingClientRect();
        return { name: el.querySelector('.part-name').textContent, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), selected: el.classList.contains('is-selected') };
      });
      const overflow = document.documentElement.scrollWidth > window.innerWidth || document.documentElement.scrollHeight > window.innerHeight;
      return {
        mode: g.mode,
        bodies: g.world.bodies.filter((b) => !b.isStatic).map((b) => ({ k: b.kind, x: Math.round(b.x), y: Math.round(b.y), a: +b.angle.toFixed(2), hp: Math.round(b.health) })),
        joints: g.world.joints.length,
        boxes,
        parts,
        overflow,
        titleText: document.getElementById('title').classList.contains('is-hidden') ? null : document.querySelector('#title-count')?.textContent,
      };
    });
    console.log(`\n===== ${name} =====`);
    console.log('mode', info.mode, 'joints', info.joints, 'overflow', info.overflow, 'title', info.titleText);
    console.log('boxes', JSON.stringify(info.boxes));
    console.log('parts', info.parts.map((p) => `${p.name}@${p.x},${p.y} ${p.w}x${p.h}${p.selected ? '*' : ''}`).join(' | '));
    console.log('bodies', info.bodies.map((b) => `${b.k}@${b.x},${b.y}${b.a ? `/${b.a}` : ''}`).join(' '));

    // ASCII luminance map of the saved frame.
    const data = readFileSync(`screenshots/${name}.jpg`).toString('base64');
    const ascii = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 96; c.height = 36;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 96, 36);
      const d = ctx.getImageData(0, 0, 96, 36).data;
      const ramp = ' .:-=+*#%@';
      let out = '';
      for (let y = 0; y < 36; y += 1) {
        let line = '';
        for (let x = 0; x < 96; x += 1) {
          const i = (y * 96 + x) * 4;
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          line += ramp[Math.min(9, Math.floor((lum / 255) * 10))];
        }
        out += `${line}\n`;
      }
      return out;
    }, data);
    console.log(ascii);
  }
  await browser.close();
})();
