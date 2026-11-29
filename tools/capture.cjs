// Local screenshot rig: opens the real game in Chromium at 1280x720 and captures each showcase
// frame as a JPEG, logging page errors and world stats. Run with NODE_PATH set to the global npm
// modules, then: node tools/capture.cjs
const { execSync } = require('node:child_process');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');

function loadPlaywright() {
  const globalRoot = (() => {
    try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; }
  })();
  const candidates = [
    'playwright',
    process.env.PLAYWRIGHT_PATH,
    globalRoot && join(globalRoot, '@playwright/test/node_modules/playwright'),
    globalRoot && join(globalRoot, 'playwright'),
    'C:/Users/jonatan/AppData/Roaming/npm/node_modules/@playwright/test/node_modules/playwright',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try { return require(candidate); } catch { /* try the next location */ }
  }
  throw new Error('playwright not found; set PLAYWRIGHT_PATH to its directory');
}

const { chromium } = loadPlaywright();

const SHOTS = [
  ['1-yard', '?shot=cover'],
  ['2-collapse', '?shot=collapse'],
  ['3-title', '?shot=title'],
  ['4-repair', '?shot=repair'],
];

(async () => {
  mkdirSync('screenshots', { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => console.log(`[pageerror] ${err.message}`));

  for (const [name, query] of SHOTS) {
    await page.goto(`http://127.0.0.1:8099/${query}`, { waitUntil: 'load' });
    const ready = await page.waitForFunction('window.__scraplineReady === true', null, { timeout: 20000 })
      .then(() => true).catch(() => false);
    await page.waitForTimeout(250);
    const stats = await page.evaluate(() => {
      const g = window.scrapline;
      if (!g) return { error: 'no game' };
      const world = g.world;
      return {
        mode: g.mode,
        bodies: world.bodies.filter((b) => !b.isStatic).length,
        joints: world.joints.length,
        contacts: world.contacts.length,
        stress: Number(g.maxStress().toFixed(2)),
        cargo: g.level.cargo ? [Math.round(g.level.cargo.x), Math.round(g.level.cargo.y)] : null,
        done: g.level.mission.down,
        complete: g.level.mission.complete,
        scars: world.scars.length,
        broken: world.scars.map((s) => [Math.round(s.x), Math.round(s.y)]),
        selected: g.selectedJoint ? {
          type: g.selectedJoint.type,
          broken: world.scars.some((s) => s.joint === g.selectedJoint),
          peak: Number((g.selectedJoint.peak ?? 0).toFixed(2)),
        } : null,
        scrap: g.level.scrap,
        tool: g.tool,
      };
    });
    console.log(name, 'ready=', ready, JSON.stringify(stats));
    await page.screenshot({ path: `screenshots/${name}.jpg`, type: 'jpeg', quality: 86 });
  }
  await browser.close();
})();
