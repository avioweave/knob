// main.js - the knob demo: shared lab parts (demo/lab.js) plus the knob's picture, pretend controls and the
// read-only "Is it a plain USB device?" check.
import { Knobs, createMockKnobs } from '../src/knob.js';
import { describeUsbDevice } from '../src/usb-info.js';
import { startDemo } from './lab.js';
import { drawPicture, viewState, PICTURE_W, PICTURE_H } from './picture.js';

function pretendControls(mock) {
  const box = document.createElement('div');
  box.className = 'pretendControls';
  const btn = (label, cls, onclick) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = cls; b.onclick = onclick; return b; };
  box.append(
    btn('Outer ⟲', 'p-outer-ccw', () => mock.turn('outer', -1)), btn('Outer ⟳', 'p-outer-cw', () => mock.turn('outer', 1)),
    btn('Inner ⟲', 'p-inner-ccw', () => mock.turn('inner', -1)), btn('Inner ⟳', 'p-inner-cw', () => mock.turn('inner', 1)));
  const push = btn('Push (hold)', 'p-push', null);
  push.onpointerdown = () => mock.push(true);
  push.onpointerup = push.onpointerleave = () => { if (mock.pressed.has(5)) mock.push(false); };
  box.append(push);
  return box;
}

const demo = startDemo({
  name: 'knob', Library: Knobs, createMock: createMockKnobs, pictureSize: [PICTURE_W, PICTURE_H],
  drawPicture, viewState, pretendControls,
});

// Read-only WebUSB look: lists every USB device; formats the descriptors the browser already has. Never opens it.
const usbBtn = document.getElementById('usbProbe');
const usbOut = document.getElementById('usbOut');
usbBtn.hidden = !navigator.usb && !new URLSearchParams(location.search).has('mock');
usbBtn.onclick = async () => {
  try {
    const usb = demo.usb || navigator.usb;
    const d = await usb.requestDevice({ filters: [] });
    usbOut.textContent = describeUsbDevice(d);
  } catch (e) {
    usbOut.textContent = e.name === 'NotFoundError' ? 'No USB device was picked.' : `Could not look: ${e.message}`;
  }
};
