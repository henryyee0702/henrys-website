/* global document, window, Image, jsQR */
// node scripts/verify-atlas-films.mjs http://localhost:4321 mobile webkit
import assert from 'node:assert/strict';
import { log } from 'node:console';
import { createRequire } from 'node:module';
import process from 'node:process';
import { chromium, devices, webkit } from 'playwright';

const [host = 'http://localhost:4321', mode = 'mobile', engine = 'chrome', motion = 'normal'] = process.argv.slice(2);
const profiles = {
  mobile: devices['iPhone 13'],
  tablet: devices['iPad (gen 7)'],
  desktop: { viewport: { width: 1440, height: 900 } },
};
const places = {
  taiwan: 'https://youtu.be/RyuGHz8OxaE?si=dFR5AdT9tiaLMdZr',
  maryland: 'https://youtu.be/Y-fWkrib8aU?si=Wh4VEB1Dv2i2NvJE',
  'san-diego': 'https://youtu.be/kJjMvYuUWP4?si=ujNXqb8Nk3vqoPUZ',
  shanghai: 'https://www.instagram.com/reel/DfZpNUqzILF/?cnvx=NW12czM2bHR0YW53',
};
assert.ok(Object.hasOwn(profiles, mode));
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
  channel: 'chrome', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});
try {
  // Decode screenshots with a separate reader on a blank page. Never inject
  // the test decoder into the portfolio or read the encoder's matrix.
  const scanner = await browser.newPage();
  await scanner.addScriptTag({ path: createRequire(import.meta.url).resolve('jsqr') });
  async function decode(png) {
    return scanner.evaluate(async data => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const canvas = document.createElement('canvas');
      const w = canvas.width = img.naturalWidth, h = canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data;
    }, png.toString('base64'));
  }

  const page = await browser.newPage({
    ...profiles[mode],
    // Cover both 2x and 3x on the same phone. Finder reflections can
    // affect decoding differently when modules land on whole pixels.
    ...(mode === 'mobile' && motion === 'reduce' ? { deviceScaleFactor: 2 } : {}),
    reducedMotion: motion === 'reduce' ? 'reduce' : 'no-preference',
  });
  const errors = [];
  page.setDefaultTimeout(14000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (motion === 'fallback') await page.addInitScript(() => { window.WebGL2RenderingContext = undefined; });
  const room = page.locator('[data-film-room]');
  await page.goto(host + '/about/#place-taiwan', { waitUntil: 'domcontentloaded' });
  await page.locator(motion === 'fallback' ? '[data-static]' : '[data-ready] canvas').waitFor();
  const firstCanvas = await page.locator('.atlas-stage canvas').elementHandles();
  const tap = async locator => mode === 'desktop' ? locator.click() : locator.tap();
  // Test real outbound clicks, without playing media or contacting the platforms.
  await page.context().route(/^https:\/\/(youtu\.be|www\.instagram\.com)\//, route =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Film</title>' }));
  for (const [id, expected] of Object.entries(places)) {
    if (id !== 'taiwan') {
      await tap(page.locator(`.atlas-index [data-place="${id}"]`));
      if (motion === 'normal') await page.waitForTimeout(1900);
    }
    assert.equal(await page.locator('.atlas-index [aria-current="location"]').getAttribute('data-place'), id);
    const position = await page.locator('[data-playhead]').inputValue();
    const orbit = motion !== 'fallback' && ['taiwan', 'san-diego'].includes(id);
    if (orbit) await tap(page.locator('.atlas-stage'));
    else await tap(page.locator('[data-film-open]'));
    await room.waitFor();
    const dial = room.locator('[data-film-screen]');
    if (motion === 'fallback') await room.locator('[data-film-print]').evaluate(img => img.decode());
    else {
      if (orbit) {
        // Turning a building is a continuous gesture. A click switches
        // viewpoints but must never be synthesized by a drag release.
        await dial.locator('canvas').waitFor();
        assert.equal(await dial.getAttribute('data-scannable'), null);
        const box = await dial.boundingBox();
        const x = box.x + box.width * .5, y = box.y + box.height * .23;
        if (engine === 'chrome' && mode !== 'desktop') {
          const touch = await page.context().newCDPSession(page);
          const send = (type, n) => touch.send('Input.dispatchTouchEvent', {
            type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + box.height * n / 24 }],
          });
          await send('touchStart', 0);
          for (let i = 1; i <= 12; i++) await send('touchMove', i);
          await send('touchEnd', 12);
          await touch.detach();
        } else if (mode === 'desktop') {
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + .06 * box.width, y + .5 * box.height, { steps: 14 });
          await page.mouse.up();
        } else await tap(dial);
      } else await tap(dial);
      await room.locator('[data-scannable]').waitFor();
    }
    assert.equal(await decode(await dial.screenshot()), expected, id + ' QR');
    const cover = room.locator('[data-film-play]');
    assert.equal(await cover.getAttribute('href'), expected);
    assert.ok(await cover.locator('img').evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
    assert.ok(await room.evaluate(d => d.scrollWidth <= d.clientWidth + 1));
    assert.equal(await page.locator('video,iframe').count(), 0);
    const tab = page.context().waitForEvent('page');
    await tap(cover);
    const popup = await tab;
    await popup.waitForURL(expected);
    await popup.close();
    if (id === 'taiwan') await page.keyboard.press('Escape');
    else {
      if (id === 'maryland' && motion !== 'fallback') {
        await tap(dial);
        await room.locator('[data-scannable]').waitFor({ state:'detached' });
        assert.ok(await room.isVisible());
      }
      await tap(room.locator('.film-back'));
    }
    await room.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('[data-playhead]').inputValue(), position);
    assert.equal(await page.locator('.atlas-stage canvas').count(), firstCanvas.length);
    if (firstCanvas.length) assert.ok(await firstCanvas[0].evaluate(el => el === document.querySelector('.atlas-stage canvas')));
    log(mode, engine, motion, id, 'OK');
  }
  assert.deepEqual(errors, []);
  await page.close();
  await scanner.close();
} finally {
  await browser.close();
}
