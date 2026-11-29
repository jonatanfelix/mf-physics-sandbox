// Browser play-test: builds with the real pointer and keyboard, runs the simulation, pauses,
// resets and returns to the contract board. Run with: node tools/playtest.cjs
const { execSync } = require('node:child_process');
const { join } = require('node:path');

function loadPlaywright() {
  const root = (() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })();
  for (const c of ['playwright', root && join(root, '@playwright/test/node_modules/playwright'), root && join(root, 'playwright')].filter(Boolean)) {
    try { return require(c); } catch { /* next */ }
  }
  throw new Error('playwright not found');
}
const { chromium } = loadPlaywright();

const check = (ok, message) => {
  if (!ok) throw new Error(message);
  console.log(`ok - ${message}`);
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

  await page.goto('http://127.0.0.1:8099/');
  await page.waitForFunction('window.__scraplineReady === true');
  check(await page.locator('#title').isVisible(), 'title screen is shown');
  check(await page.locator('.mission').count() === 4, 'four contracts on the board');
  check(await page.locator('.part').count() === 6, 'six parts in the toolbar');

  await page.locator('.mission[data-level="drop"]').click();
  await page.locator('#enter').click();
  check(await page.locator('#title').isHidden(), 'enter hides the title');

  const baseline = await page.evaluate(() => window.scrapline.world.bodies.filter((b) => !b.isStatic).length);
  const canvas = page.locator('#yard');
  const box = await canvas.boundingBox();
  const at = (x, y) => ({ x: box.x + (x / 1280) * box.width, y: box.y + (y / 720) * box.height });

  await page.locator('.part[data-part="crate"]').click();
  for (const x of [300, 340]) {
    const p = at(x, 260);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
  }
  const afterCrate = await page.evaluate(() => ({
    bodies: window.scrapline.world.bodies.filter((x) => !x.isStatic).length,
    joints: window.scrapline.world.joints.length,
  }));
  check(afterCrate.bodies === baseline + 2, 'pointer places crates');
  check(afterCrate.joints > 0, 'adjacent crates are welded together');

  await page.locator('.part[data-part="plank"]').click();
  const c = at(500, 300);
  const d = at(620, 300);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(d.x, d.y, { steps: 6 });
  await page.mouse.up();
  const afterBeam = await page.evaluate(() => ({
    bodies: window.scrapline.world.bodies.filter((x) => !x.isStatic).length,
    joints: window.scrapline.world.joints.length,
  }));
  check(afterBeam.bodies === afterCrate.bodies + 1, 'drag places a stretched beam');
  check(afterBeam.joints >= afterCrate.joints, 'beams keep the existing welds');

  await page.keyboard.press('Space');
  await page.waitForTimeout(800);
  const running = await page.evaluate(() => ({ mode: window.scrapline.mode, time: window.scrapline.world.time, bodies: window.scrapline.world.bodies.length }));
  check(running.mode === 'run' && running.time > 0.2, 'space starts the physics clock');

  await page.keyboard.press('Space');
  check(await page.evaluate(() => window.scrapline.mode === 'edit'), 'space pauses back to edit');
  await page.keyboard.press('r');
  await page.evaluate(() => {
    const g = window.scrapline;
    g.level.cargo.x = g.level.pad.x;
    g.level.cargo.y = g.level.pad.y - 20;
    g.level.cargo.vx = 0;
    g.level.cargo.vy = 0;
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(900);
  const delivered = await page.evaluate(() => ({ complete: window.scrapline.level.mission.complete, banner: !document.getElementById('complete').classList.contains('is-hidden') }));
  check(delivered.complete && delivered.banner, 'delivering the freight clears the contract');
  await page.keyboard.press('Space');
  await page.keyboard.press('r');
  const reset = await page.evaluate(() => window.scrapline.world.bodies.filter((x) => !x.isStatic).length);
  check(reset === baseline, 'reset rebuilds the yard from the contract');

  await page.locator('#title-toggle').click();
  check(await page.locator('#title').isVisible(), 'contracts button returns to the board');

  // The repair tool: a snapped bridge weld is re-laid in place and paid for in scrap.
  await page.goto('http://127.0.0.1:8099/?shot=repair');
  await page.waitForFunction('window.__scraplineReady === true');
  const snapped = await page.evaluate(() => ({
    scrap: window.scrapline.level.scrap,
    joints: window.scrapline.world.joints.length,
    scars: window.scrapline.world.scars.length,
    x: Math.round(window.scrapline.world.scars[0].x),
    y: Math.round(window.scrapline.world.scars[0].y),
    tool: window.scrapline.tool,
    meter: document.getElementById('joint-pct').textContent,
  }));
  check(snapped.tool === 'repair' && snapped.scars === 1, 'repair shot starts with a snapped weld selected');
  check(snapped.meter === 'BROKEN', 'joint meter names the broken weld');
  await page.mouse.click(snapped.x, snapped.y);
  const patched = await page.evaluate(() => ({
    scrap: window.scrapline.level.scrap,
    joints: window.scrapline.world.joints.length,
    scars: window.scrapline.world.scars.length,
    toast: document.getElementById('toast').textContent,
  }));
  check(patched.scars === 0 && patched.joints === snapped.joints + 1, 'repair tool re-lays the snapped weld');
  check(patched.scrap === snapped.scrap - 10, 'each weld repair costs 10 scrap');

  check(errors.length === 0, `no page errors (${errors.join('; ')})`);
  await browser.close();
  console.log('play-test passed');
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});




