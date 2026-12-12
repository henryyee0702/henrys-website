/* global document, performance, URL, window */
// Run against a built site with GPU acceleration available, for example
// node scripts/verify-portfolio.mjs http://localhost:4321 mobile webkit
import assert from 'node:assert/strict';
import process from 'node:process';
import { log } from 'node:console';
import { chromium, devices, webkit } from 'playwright';

const [host = 'http://localhost:4321', mode = 'mobile', engine = 'chrome'] = process.argv.slice(2);
const screens = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  tablet: devices['iPad (gen 7)'],
  mobile: devices['iPhone 13'],
};
assert.ok(Object.hasOwn(screens, mode) && ['webkit', 'chrome'].includes(engine));
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});

async function verifyBooklet(page) {
  const requests = [];
  const record = (request) => {
    const name = new URL(request.url()).pathname.split('/').pop();
    if (/(front|back)(?:\.[^./]+)?\.(webp|jpg)$/.test(name)) requests.push(name.split('.')[0]);
  };
  page.on('request', record);
  await page.goto(new URL('/#honor-2022', host).href, { waitUntil: 'domcontentloaded' });
  const viewer = page.locator('.honor-shell');
  await viewer.locator('canvas:visible').waitFor();
  await viewer.locator('[tabindex="0"]').waitFor();
  await page.locator('.honor-navigation button', { hasText: 'We愛' }).click();
  await viewer.locator('[data-unfolding][tabindex="0"]').waitFor();
  await viewer.locator('[data-unfolding]').waitFor({ state: 'detached' });
  await viewer.locator('[aria-label*="上海"][tabindex="0"]').waitFor();
  assert.equal(await viewer.getByRole('button').count(), 0);
  assert.equal(await viewer.getByRole('link').count(), 1);
  assert.equal(await viewer.locator('canvas').count(), 1);
  const expected = ['book-award-front', 'nsysu-emblem-back', 'shanghai-finalist-back', 'shanghai-finalist-front'];
  assert.deepEqual([...new Set(requests)].sort(), expected);
  // A preload and a consumer can both emit request events for one cached
  // response. Only count transfers where the browser received bytes.
  const transfers = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => /(front|back)(?:\.[^./]+)?\.(webp|jpg)$/.test(entry.name) && entry.transferSize > 0)
    .map(entry => new URL(entry.name).pathname.split('/').pop().split('.')[0]));
  assert.equal(new Set(transfers).size, transfers.length, 'a scan was transferred twice');
  page.off('request', record);
  return { requests, transfers };
}

async function verifyAtlas(page) {
  await page.goto(new URL('/about/', host).href, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-reel] .atlas-stage[data-ready]').waitFor();
  const play = page.locator('[data-tour]');
  assert.equal(await page.locator('[data-opening]').count(), 1);
  assert.equal(await page.locator('.atlas-marker:visible,.atlas-index:visible,.atlas-identity:visible,.site-navigation:visible,.atlas-time:visible,.atlas-gesture:visible').count(), 0);
  const globe = await page.locator('.atlas-canvas').boundingBox();
  assert.ok(globe && globe.x >= -1 && globe.y >= -1 && Math.abs(globe.width - globe.height) <= 1);
  await play.click();
  await page.locator('[data-tour][data-state="playing"]').waitFor();
  await play.click();
  await page.locator('[data-entering]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.atlas-marker:visible').count(), 4);
  const screenTop = (await page.locator('.atlas-stage').boundingBox()).y;
  // Sample in both directions and verify that the captions, playhead and
  // sticky stage agree before following a certificate link.
  const stops = [[.14, 'taiwan'], [.35, 'maryland'], [.59, 'san-diego'], [.84, 'shanghai'], [.35, 'maryland'], [0, '']];
  for (const [progress, place] of stops) {
    await page.evaluate(fraction => {
      window.scrollTo({ top: document.querySelector('[data-track]').offsetHeight * fraction, behavior: 'instant' });
    }, progress);
    await page.waitForFunction(([fraction, place]) => {
      const current = document.querySelector('.atlas-index [aria-current]')?.dataset.place ?? '';
      const slider = document.querySelector('[data-playhead]').valueAsNumber;
      return !document.querySelector('[data-scrubbing]') && current === place && Math.abs(slider - fraction * 1000) <= 1;
    }, [progress, place]);
    assert.ok(Math.abs((await page.locator('.atlas-stage').boundingBox()).y - screenTop) < 2, 'stage moved during the take');
    if (place) await page.locator(`[data-story="${place}"] .atlas-story-links a`).first().click({ trial: true });
  }
  await page.locator('[data-map-point="taiwan"]').click();
  await page.locator('[data-tour]').click();
  await page.locator('[data-tour][data-state="playing"]').waitFor();
  await page.locator('[data-tour]').click();
  await page.locator('[data-tour][data-state="paused"]').waitFor();
  const slider = page.locator('[data-playhead]');
  await slider.press('End');
  await page.locator('[data-tour][data-state="ended"]').waitFor();
  assert.equal(await page.locator('.atlas-canvas').count(), 1);
  assert.equal(await page.locator('video, iframe').count(), 0);
  await page.locator('.atlas-index [data-place="shanghai"]').click();
  const link = page.locator('[data-story="shanghai"] a[href*="honor-2026-shanghai"]');
  await link.click();
  const turning = page.locator('.honor-shell [data-unfolding]');
  await turning.waitFor();
  const screen = page.viewportSize();
  if (mode !== 'desktop') {
    // Rotate during the turn, after the initial closed-cover hold.
    await page.waitForTimeout(480);
    assert.equal(await turning.count(), 1);
    await page.setViewportSize({ width: screen.height, height: screen.width });
  }
  await turning.waitFor({ state: 'detached' });
  await page.locator('.honor-shell [aria-label*="上海"][tabindex="0"]').waitFor();
  if (mode !== 'desktop') {
    const checkPosition = () => page.waitForFunction(() => {
      const rect = document.querySelector('.honor-shell canvas')?.getBoundingClientRect();
      const anchor = document.getElementById('honor-2026-shanghai');
      return rect && rect.top >= 0 && rect.bottom <= window.innerHeight + 1
        && Math.abs(anchor.getBoundingClientRect().top) <= 3;
    });
    await checkPosition();
    await page.setViewportSize(screen);
    await checkPosition();
    assert.equal(await turning.count(), 0);
  }
}

try {
  const page = await browser.newPage(screens[mode]);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 240));
  });
  const scans = await verifyBooklet(page);
  await verifyAtlas(page);
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  log(JSON.stringify({ mode, engine, scans, errors }));
} finally {
  await browser.close();
}
