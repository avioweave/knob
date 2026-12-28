// Knob tests: the knob's controls and default mapping against the pretend knob, and the read-only USB description.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Knobs, createMockKnobs, KNOB_CONTROLS, VERSION, describeUsbDevice, KNOB_STORAGE_KEY, memoryStorage } from '../src/index.js';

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

test('shared origin: only the knob picked on this page reopens; Forget all leaves the yoke and pedals allowed', async () => {
  const YOKE = { vendorId: 0x294b, productId: 0x1900, productName: 'Yoke (mock)' };
  const PEDALS = { vendorId: 0x06a3, productId: 0x0763, productName: 'Rudder pedals (mock)' };
  const bus = createMockKnobs(3, { each: [{}, YOKE, PEDALS] });
  bus.grant(1); bus.grant(2);                          // allowed on the yoke and pedals demos (same site)
  const storage = memoryStorage();
  const first = new Knobs({ hid: bus.hid, gamepads: null, storage });
  assert.deepEqual(await first.reconnect(), []);       // the chooser takes any game controller, so ids alone can't tell
  bus.pickNext(0); await first.connect();
  assert.deepEqual(JSON.parse(storage.getItem(KNOB_STORAGE_KEY)), ['2341:8036']);
  await first.devices[0].close();
  const knobs = new Knobs({ hid: bus.hid, gamepads: null, storage });
  const opened = await knobs.reconnect();
  assert.deepEqual(opened.map((d) => d.hidDevice), [bus.devices[0].hidDevice]);
  assert.equal(bus.devices[1].counts.opens, 0);
  assert.equal(bus.devices[2].counts.opens, 0);
  await knobs.forgetAll();
  assert.deepEqual((await bus.hid.getDevices()).map((d) => d.productName), ['Yoke (mock)', 'Rudder pedals (mock)']);
  assert.equal(storage.getItem(KNOB_STORAGE_KEY), null);
  assert.equal(KNOB_STORAGE_KEY, 'avioweave-knob:picked');
});
