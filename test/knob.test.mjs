// Knob tests: the knob's controls and default mapping against the pretend knob, and the read-only USB description.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Knobs, createMockKnobs, KNOB_CONTROLS, VERSION, describeUsbDevice } from '../src/index.js';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

test('VERSION matches package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
  assert.equal(pkg.name, '@lewismoten/avioweave-knob');
});

test('pretend knob: rings turn, push presses, through the default mapping', async () => {
  const bus = createMockKnobs(1);
  const knobs = new Knobs({ hid: bus.hid, gamepads: bus.gamepads });
  const k = await knobs.connect();
  await tick();
  const turns = [];
  k.addEventListener('turn', (e) => turns.push(`${e.detail.control}${e.detail.delta}`));
  bus.devices[0].turn('inner', 2); bus.devices[0].turn('outer', -1);
  bus.devices[0].push(true);
  assert.deepEqual(turns, ['inner1', 'inner1', 'outer-1']);
  assert.equal(k.values.push, true);
  assert.equal(k.id, 'knob 1');
  assert.deepEqual(KNOB_CONTROLS.map((c) => c.name), ['inner', 'outer', 'push']);
  assert.match(k.diagnostics(), new RegExp(`^AvioWeave Knob ${VERSION.replace(/\./g, '\\.')}`));
  // the published USB id is in the chooser filter along with the game controller filters
  assert.ok(bus.requests[0].filters.some((f) => f.vendorId === 0x16d0 && f.productId === 0x0e8a));
});

test('describeUsbDevice formats a vendor-specific device without opening it', () => {
  let opened = false;
  const d = {
    productName: 'Knob', vendorId: 0x16d0, productId: 0x0e8a, deviceClass: 0xff, deviceSubclass: 0xff, deviceProtocol: 0xff,
    usbVersionMajor: 2, usbVersionMinor: 0, usbVersionSubminor: 0, open() { opened = true; },
    configurations: [{ configurationValue: 1, interfaces: [{ interfaceNumber: 0, alternates: [{ alternateSetting: 0, interfaceClass: 0xff, interfaceSubclass: 0xff, interfaceProtocol: 0xff,
      endpoints: [{ endpointNumber: 4, direction: 'out', type: 'bulk', packetSize: 16 }, { endpointNumber: 3, direction: 'in', type: 'bulk', packetSize: 16 }] }] }] }],
  };
  const text = describeUsbDevice(d);
  assert.match(text, /vendor 0x16d0 product 0x0e8a/);
  assert.match(text, /device class 0xff vendor specific/);
  assert.match(text, /endpoint 3 in bulk, 16 bytes per packet/);
  assert.match(text, /No HID interface: WebHID cannot read this device/);
  assert.equal(opened, false);
});
