// knobster-main.js - the Knobster demo page: Connect knob (WebUSB), the picture, channel letter, counts and an
// event log. ?mock=1 puts a pretend knob behind Connect (the same code path as a real one); "Try without hardware"
// opens a pretend knob straight away. The library (src/knobster.js) does all the USB work.
import { Knobster, DIAL_MAPPING } from '../src/knobster.js';
import { createMockKnobster } from '../src/knobster-mock.js';
import { drawKnobs, SIZE } from './knobster-picture.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const time = (ms) => new Date(ms).toISOString().slice(11, 23);
const NAMES = { inner: 'top knob', outer: 'bottom knob' };
const dialNumber = (dial) => Object.keys(DIAL_MAPPING).find((k) => DIAL_MAPPING[k] === dial);

let mock = params.has('mock') ? createMockKnobster() : null;
const knob = new Knobster(mock ? { usb: mock.usb } : {});
const demo = { knob, mock, lastCopy: '', draws: 0 };
window.demo = demo;

// ---- picture, redrawn on the next animation frame after any change (and while an arrow fades)
const ctx = $('picture').getContext('2d');
let last = null, queued = false;
// The picture eases each knob toward its new position instead of jumping a whole click at once. A jump made the top
// knob's ridges look like they turned backward: a click turns a knob 22.5 degrees (16 clicks per turn) but its 12
// ridges are 30 degrees apart, so the nearest ridge appears to slide 7.5 degrees the other way (the wagon-wheel
// effect). Seeing the motion fixes it.
const EASE_MS = 90;                    // roughly how long one click takes to settle on screen
const shown = { inner: 0, outer: 0 };  // where the picture currently draws each knob, in clicks (may be fractional)
let lastFrame = 0;
function draw() {
  queued = false; demo.draws++;
  const now = Date.now();
  const dt = lastFrame ? Math.min(100, now - lastFrame) : 16;
  lastFrame = now;
  let moving = false;
  for (const dial of ['inner', 'outer']) {
    const gap = knob.values[dial] - shown[dial];
    if (Math.abs(gap) < 0.002) shown[dial] = knob.values[dial];
    else { shown[dial] += gap * (1 - Math.exp(-dt / (EASE_MS / 3))); moving = true; }
  }
  demo.shown = { ...shown };
  drawKnobs(ctx, { ...knob.values, inner: shown.inner, outer: shown.outer, last, now });
  if (moving || (last && now - last.time < 500)) redraw();
  else lastFrame = 0;
}
function redraw() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
$('picture').width = $('picture').height = SIZE;
redraw();

// ---- readouts and log
const signed = (n) => `${n > 0 ? '+' : ''}${n}`;
function readouts() {
  $('innerCount').textContent = signed(knob.values.inner);
  $('outerCount').textContent = signed(knob.values.outer);
  $('pushState').textContent = knob.values.push ? 'down' : 'up';
  $('channel').textContent = knob.channel == null ? '–' : knob.letter;
}
const logList = $('log');
function log(msg, cls = '') {
  const li = document.createElement('li');
  li.textContent = `${time(Date.now())}  ${msg}`;
  if (cls) li.className = cls;
  logList.prepend(li);
  while (logList.children.length > 200) logList.lastChild.remove();
}

knob.addEventListener('status', (e) => {
  $('status').textContent = e.detail.text; $('status').dataset.state = e.detail.state;
  const open = e.detail.state !== 'closed';
  $('disconnect').disabled = !open;
  $('connect').textContent = open ? 'Connect again' : 'Connect knob';
});
knob.addEventListener('hello', (e) => log(`hello reply ${e.detail.bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ')}: channel ${e.detail.letter}, ${e.detail.slots} slots`));
knob.addEventListener('channel', (e) => { log(`channel ${e.detail.letter}`, 'channel'); readouts(); });
knob.addEventListener('ready', () => log('set-up sent; turn or press the knob'));
knob.addEventListener('noreply', (e) => log(`no reply to hello yet (try ${e.detail.attempt}), saying hello again`));
knob.addEventListener('turn', (e) => {
  const { dial, device, direction } = e.detail;
  last = { dial, direction, time: Date.now() };
  log(`turn ${NAMES[dial] || dial} ${direction > 0 ? '+1 clockwise' : '-1 counter-clockwise'} · dial ${device}`, 'turn');
  readouts(); redraw();
});
knob.addEventListener('press', () => { log('press (top knob pushed in)', 'press'); readouts(); redraw(); });
knob.addEventListener('release', () => { log('release', 'release'); readouts(); redraw(); });
knob.addEventListener('log', (e) => { if (/^(Lost|Could not|Unknown|Keep-alive failed)/.test(e.detail.message)) log(e.detail.message); });
knob.addEventListener('disconnect', (e) => { log(e.detail.reason === 'lost' ? 'knob lost (unplugged?)' : 'disconnected'); readouts(); redraw(); });

// ---- buttons
const support = Knobster.support();
if (!support.usb && !mock) { $('noUsb').hidden = false; $('connect').disabled = true; }
const showPretend = () => { $('pretendControls').hidden = !mock; };
showPretend();

async function run(open) {
  try { await open(); } catch (e) {
    if (e.name === 'NotFoundError') log('no knob was picked');
    else if (e.name !== 'AbortError') log(`could not connect: ${e.message}`);
  }
  readouts(); redraw();
}
$('connect').onclick = () => run(() => knob.connect());
$('disconnect').onclick = () => run(() => knob.close());
$('pretend').onclick = () => {
  if (!mock || knob.usb !== mock.usb) mock = createMockKnobster();
  demo.mock = mock;
  knob.usb = mock.usb;
  showPretend();
  log('pretend knob (answers like the real one)');
  run(() => knob.open(mock.device));
};
$('keepAlive').onchange = (e) => { knob.keepAlive = e.target.checked; log(`keep re-sending the set-up: ${knob.keepAlive ? 'on' : 'off'}`); };
$('copy').onclick = async () => {
  demo.lastCopy = knob.diagnostics();
  try { await navigator.clipboard.writeText(demo.lastCopy); log('report copied'); } catch { log('could not copy; the report is in the console'); console.log(demo.lastCopy); }
};

// pretend knob buttons
const pc = $('pretendControls');
// The pretend buttons only work while the pretend knob is the one connected. If they are clicked
// at any other time (for example while a real knob is connected), say so instead of failing.
const withMock = (action) => () => {
  if (!mock || knob.usb !== mock.usb) { log('the pretend buttons drive the pretend knob: click "Try without hardware" first'); return; }
  action(mock);
};
const turnPretend = (dial, direction) => withMock((m) => m.turn(Number(dialNumber(dial)), direction));
pc.querySelector('.p-outer-ccw').onclick = turnPretend('outer', -1);
pc.querySelector('.p-outer-cw').onclick = turnPretend('outer', 1);
pc.querySelector('.p-inner-ccw').onclick = turnPretend('inner', -1);
pc.querySelector('.p-inner-cw').onclick = turnPretend('inner', 1);
const push = pc.querySelector('.p-push');
push.onpointerdown = withMock((m) => m.press());
push.onpointerup = push.onpointerleave = () => { if (mock && knob.usb === mock.usb && knob.values.push) mock.release(); };

// a knob allowed on an earlier visit: open it without a click (always redoes the hello and the set-up)
if (!mock && support.usb) run(() => knob.reconnect());
readouts();
