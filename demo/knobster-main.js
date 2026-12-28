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
function draw() {
  queued = false; demo.draws++;
  const now = Date.now();
  drawKnobs(ctx, { ...knob.values, last, now });
  if (last && now - last.time < 500) redraw();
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
pc.querySelector('.p-outer-ccw').onclick = () => mock.turn(Number(dialNumber('outer')), -1);
pc.querySelector('.p-outer-cw').onclick = () => mock.turn(Number(dialNumber('outer')), 1);
pc.querySelector('.p-inner-ccw').onclick = () => mock.turn(Number(dialNumber('inner')), -1);
pc.querySelector('.p-inner-cw').onclick = () => mock.turn(Number(dialNumber('inner')), 1);
const push = pc.querySelector('.p-push');
push.onpointerdown = () => mock.press();
push.onpointerup = push.onpointerleave = () => { if (knob.values.push) mock.release(); };

// a knob allowed on an earlier visit: open it without a click (always redoes the hello and the set-up)
if (!mock && support.usb) run(() => knob.reconnect());
readouts();
