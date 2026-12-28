// Browser test for the Knobster demo page (index.html), headless Chromium via Playwright.
//   python3 -m http.server 18781 --bind 127.0.0.1   then
//   NODE_PATH=<dir with playwright> node test/browser-knobster.mjs http://127.0.0.1:18781/ [out-dir]
// ?mock=1: Connect knob -> pretend navigator.usb chooser -> open/claim -> hello -> reply -> set-up -> events, with
// the pretend knob answering with the bytes seen on the real one. Also "Try without hardware", keep-alive, Copy
// report, no page scrolling at 1440x760 and 1280x700, and the phone width. Exits non-zero on any failure.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = (process.argv[2] || 'http://127.0.0.1:18781/').replace(/\/?$/, '/');
const out = process.argv[3] || '.';
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 760 } });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms = 120) => page.waitForTimeout(ms);
const text = (sel) => page.textContent(sel);
// fits = no page scrollbars AND nothing hidden below the window (the log's and the picture's bottoms are on screen)
const noScroll = () => page.evaluate(() => {
  const b = (sel) => Math.round(document.querySelector(sel).getBoundingClientRect().bottom);
  const r = { h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, ih: innerHeight, iw: innerWidth, log: b('#log'), pic: b('#picture'), logH: Math.round(document.querySelector('#log').getBoundingClientRect().height) };
  r.fits = r.h <= r.ih && r.w <= r.iw && r.log <= r.ih && r.pic <= r.ih && r.logH >= 80;
  return r;
});

// ---- 1. ?mock=1: Connect knob goes through the real code path
await page.goto(base + '?mock=1');
await page.waitForFunction(() => window.demo);
check('title', (await page.title()) === 'AvioWeave Knob demo');
check('status before connecting', /Not connected/.test(await text('#status')));
await page.click('#connect');
await page.waitForFunction(() => window.demo.knob.state === 'ready');
check('chooser asked for 16d0:0e8a only', await page.evaluate(() => JSON.stringify(window.demo.mock.usb.requests[0].filters) === '[{"vendorId":5840,"productId":3722}]'));
check('status says connected, channel A', /Connected, channel A/.test(await text('#status')));
check('channel letter A shown', (await text('#channel')) === 'A');
check('sent hello, reset and the 7 set-up lines', await page.evaluate(() => window.demo.mock.sent.length === 9 && window.demo.mock.sent[0].startsWith('03 ff 01 01')));
check('log shows the hello reply', /hello reply 02 07 00 07 05 05 00 02 03: channel A, 2 slots/.test(await text('#log')));

await page.click('.p-inner-cw'); await page.click('.p-inner-cw'); await page.click('.p-outer-ccw');
await wait();
check('top knob +2, bottom knob -1', (await text('#innerCount')) === '+2' && (await text('#outerCount')) === '-1');
check('log names the knob and the dial number', /turn top knob \+1 clockwise · dial 0/.test(await text('#log')) && /turn bottom knob -1 counter-clockwise · dial 1/.test(await text('#log')));
const push = await page.$('.p-push');
const box = await push.boundingBox();
await page.mouse.move(box.x + 10, box.y + 10); await page.mouse.down(); await wait();
check('push held', (await text('#pushState')) === 'down' && /press \(top knob pushed in\)/.test(await text('#log')));
const green = await page.evaluate(() => {
  const c = document.getElementById('picture');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 140 && d[i + 1] > 200 && d[i + 2] > 110 && d[i + 2] < 160) n++;
  return n;
});
check('picture lights the top knob while pushed', green > 100, `${green}`);
await page.mouse.up(); await wait();
check('push let go', (await text('#pushState')) === 'up' && /release/.test(await text('#log')));
const yellow = await page.evaluate(() => {
  const c = document.getElementById('picture');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 170 && d[i + 2] < 140) n++;
  return n;
});
check('picture is drawn (yellow bottom-knob marker)', yellow > 100, `${yellow}`);
check('no repeats sent with keep-alive off', await page.evaluate(() => window.demo.mock.sent.length === 9));

// keep-alive on: set-up lines are re-sent; off again: they stop
await page.check('#keepAlive'); await wait(450); await page.uncheck('#keepAlive');
const n1 = await page.evaluate(() => window.demo.mock.sent.length);
await wait(300);
const n2 = await page.evaluate(() => window.demo.mock.sent.length);
check('keep-alive re-sends set-up lines, and stops', n1 >= 12 && n2 === n1, `${n1} ${n2}`);

await page.click('#copy'); await wait();
const copied = await page.evaluate(() => window.demo.lastCopy);
check('Copy report: hello bytes, channel, no serial', /hello reply: 02 07 00 07 05 05 00 02 03/.test(copied) && /channel: A/.test(copied) && !/MOCK-0001/.test(copied));

let s = await noScroll();
check('1440x760: no page scrolling, all on screen', s.fits, JSON.stringify(s));
await page.screenshot({ path: `${out}/knobster-1440x760.png` });
// fill the log, then check it scrolls inside and the page still doesn't
await page.evaluate(() => { for (let i = 0; i < 60; i++) window.demo.mock.turn(1, 1); });
await wait(200);
await page.setViewportSize({ width: 1280, height: 700 });
await wait(200);
s = await noScroll();
check('1280x700 with a full log: no page scrolling, all on screen', s.fits, JSON.stringify(s));
await page.screenshot({ path: `${out}/knobster-1280x700.png` });

await page.click('#disconnect');
await page.waitForFunction(() => window.demo.knob.state === 'closed');
check('Disconnect sends reset and closes', await page.evaluate(() => window.demo.mock.sent.at(-1).startsWith('03 ff 01 16') && !window.demo.mock.device.opened));

// ---- 2. Try without hardware (no ?mock)
await page.goto(base);
await page.waitForFunction(() => window.demo);
// Check what is actually on screen, not just the attribute: a CSS display rule once beat `hidden`.
check('pretend buttons are not visible before "Try without hardware"', !(await page.isVisible('.p-outer-cw')));
const errorsBefore = errors.length;
await page.evaluate(() => { document.querySelector('.p-outer-cw').click(); document.querySelector('.p-push').dispatchEvent(new PointerEvent('pointerdown')); });
await wait();
check('pretend buttons clicked with no pretend knob: a hint, no error', errors.length === errorsBefore && /click "Try without hardware" first/.test(await text('#log')), errors.slice(errorsBefore).join(' | '));
await page.click('#pretend');
await page.waitForFunction(() => window.demo.knob.state === 'ready');
check('pretend knob connects, pretend buttons shown', !(await page.$eval('#pretendControls', (e) => e.hidden)));
await page.click('.p-outer-cw');
await wait();
check('pretend knob turns the bottom knob', (await text('#outerCount')) === '+1');
// The picture eases to the new position (so the top knob's ridges don't seem to slide backward).
await page.click('.p-inner-cw');
const midway = await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(window.demo.shown.inner)))));
await wait(400);
const settled = await page.evaluate(() => window.demo.shown.inner);
check('picture eases the top knob: partway after 2 frames, settled after 400 ms', midway > 0.05 && midway < 0.99 && settled === 1, `${midway.toFixed(3)} -> ${settled}`);

// ---- 3. phone width (may scroll; the picture must fit)
await page.setViewportSize({ width: 390, height: 800 });
await wait(200);
check('phone: picture fits', (await page.$eval('#picture', (c) => c.getBoundingClientRect().width)) <= 390);
check('phone: no sideways scrolling', (await noScroll()).w <= 390);

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
