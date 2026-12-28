// Knobster over WebUSB: frame codec, decoder, hello reply, and the whole connect flow against the pretend knob, which
// answers with the bytes seen on the real knob.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  Knobster, createMockKnobster, FrameDecoder, encodeFrame, framePackets, streamPackets, parseHelloReply, decodeMessage,
  setupPayloads, setChannelPayload, channelLetter, DIAL_MAPPING, REAL_HELLO_REPLY_PACKET, VERSION,
} from '../src/index.js';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(' ');
const pad16 = (s) => { const b = s.split(' ').map((x) => parseInt(x, 16)); while (b.length < 16) b.push(0); return hex(b); };

// The OUT packets sent to the real knob, in order, that made it report (16 bytes, zero padded).
const CONFIRMED_OUT = [
  '03 ff 01 01', '03 ff 01 16',
  '07 ff 05 03 01 04 01 02', '07 ff 05 03 00 04 01 02', '07 ff 05 03 02 04 01 02', '07 ff 05 03 03 04 01 02',
  '07 ff 05 03 04 05 01 32', '09 ff 07 04 00 01 02 01 00 02', '09 ff 07 04 01 01 02 02 03 02',
].map(pad16);

test('frames: FF, length, payload; FF doubled; 16-byte packets with a count byte', () => {
  assert.deepEqual(encodeFrame([0x01]), [0xff, 0x01, 0x01]);
  assert.deepEqual(encodeFrame([0x2a, 0xff]), [0xff, 0x03, 0x2a, 0xff, 0xff]);
  assert.equal(hex(framePackets([0x01])[0]), pad16('03 ff 01 01'));
  const long = streamPackets(Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(long.length, 2);
  assert.equal(long[0][0], 15);
  assert.equal(long[1][0], 5);
  assert.equal(hex(framePackets(setChannelPayload(2))[0]), pad16('04 ff 02 2a 02'));
  assert.throws(() => setChannelPayload(16), RangeError);
});

test('decoder: ignores junk after the count, joins frames across packets, undoes doubled FF', () => {
  const d = new FrameDecoder();
  // the real event packet, with stale junk after the count
  assert.deepEqual(d.pushPacket([0x04, 0xff, 0x02, 0x0b, 0x00, 0x00, 0x04, 0xec, 0x04, 0x00, 0xf0, 0x9f, 0xaa, 0x10, 0x3f, 0x00]), [[0x0b, 0x00]]);
  // the real hello reply in one packet (then junk)
  const reply = [...REAL_HELLO_REPLY_PACKET, 0xaa, 0xbb, 0xff, 0x01];
  assert.deepEqual(d.pushPacket(reply), [[0x02, 0x07, 0x00, 0x07, 0x05, 0x05, 0x00, 0x02, 0x03]]);
  // a frame split across two packets, then two frames in one
  assert.deepEqual(d.pushPacket([0x02, 0xff, 0x02]), []);
  assert.deepEqual(d.pushPacket([0x06, 0x0d, 0x04, 0xff, 0x02, 0x0e, 0x04]), [[0x0d, 0x04], [0x0e, 0x04]]);
  // doubled FF inside a payload
  assert.deepEqual(d.pushStream([0xff, 0x03, 0x2a, 0xff, 0xff]), [[0x2a, 0xff]]);
  // garbage then a lone FF resyncs
  assert.deepEqual(d.pushStream([0x11, 0x22, 0xff, 0x05, 0x0b, 0xff, 0x02, 0x0c, 0x01]), [[0x0c, 0x01]]);
  assert.deepEqual(d.pushPacket([0x00, 0xff, 0x02, 0x0b, 0x00]), []);       // count 0: all junk
});

test('hello reply and event meanings', () => {
  const h = parseHelloReply([0x02, 0x07, 0x00, 0x07, 0x05, 0x05, 0x00, 0x02, 0x03]);
  assert.deepEqual([h.channel, h.letter, h.slots, h.mode], [0, 'A', 2, 3]);
  assert.equal(parseHelloReply([0x02, 0x01]), null);
  assert.equal(parseHelloReply([0x02, 0, 5, 0, 0, 0, 0, 4]).letter, 'F');
  assert.equal(channelLetter(15), 'P');
  assert.equal(channelLetter(16), '?');
  assert.deepEqual(decodeMessage([0x0b, 0x00]), { type: 'turn', device: 0, dial: DIAL_MAPPING[0], direction: 1 });
  assert.deepEqual(decodeMessage([0x0c, 0x01]), { type: 'turn', device: 1, dial: DIAL_MAPPING[1], direction: -1 });
  assert.deepEqual(decodeMessage([0x0d, 0x04]), { type: 'press', pin: 4 });
  assert.deepEqual(decodeMessage([0x0e, 0x04]), { type: 'release', pin: 4 });
  assert.equal(decodeMessage([0x0b, 0x07]).dial, 'dial 7');
  assert.equal(setupPayloads(2).length, 7);
  assert.deepEqual(setupPayloads(4).slice(7), [[0x04, 0x02, 0x00, 0x00], [0x04, 0x03, 0x00, 0x00]]);
});

test('the dial mapping (seen on the real knob) lives in one place: dial 0 = top/inner, dial 1 = bottom/outer', () => {
  assert.deepEqual({ ...DIAL_MAPPING }, { 0: 'inner', 1: 'outer' });
  const src = readFileSync(new URL('../src/knobster.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /TODO/);
  assert.equal(src.match(/0: 'inner'/g).length, 1);
});

test('connect: open, config 1, claim 0, hello, reply, then exactly the set-up round seen working', async () => {
  const m = createMockKnobster();
  const knob = new Knobster({ usb: m.usb, setupGapMs: 1 });
  const seen = [];
  for (const t of ['status', 'hello', 'channel', 'ready']) knob.addEventListener(t, (e) => seen.push([t, e.detail]));
  await knob.connect();
  assert.deepEqual(m.usb.requests[0].filters, [{ vendorId: 0x16d0, productId: 0x0e8a }]);
  assert.equal(m.device.opened, true);
  assert.equal(m.device.configuration.configurationValue, 1);
  assert.equal(m.device.configurations[0].interfaces[0].claimed, true);
  assert.deepEqual(m.sent, CONFIRMED_OUT);
  assert.equal(knob.state, 'ready');
  assert.deepEqual([knob.channel, knob.letter, knob.slots], [0, 'A', 2]);
  assert.equal(knob.hello.bytes.length, 9);
  assert.ok(seen.some(([t, d]) => t === 'channel' && d.letter === 'A'));
  assert.ok(seen.some(([t]) => t === 'ready'));
  assert.equal(knob.rawLog[0].hex.slice(0, 35), '0b ff 09 02 07 00 07 05 05 00 02 03');
  await knob.close();
});

test('events: turns of both dials both ways, press and release, plain names', async () => {
  const m = createMockKnobster();
  const knob = new Knobster({ usb: m.usb, setupGapMs: 1 });
  await knob.connect();
  const events = [];
  knob.addEventListener('turn', (e) => events.push(`turn ${e.detail.dial} ${e.detail.device} ${e.detail.direction}`));
  knob.addEventListener('press', (e) => events.push(`press ${e.detail.button}`));
  knob.addEventListener('release', (e) => events.push(`release ${e.detail.button}`));
  m.turn(0, 2); m.turn(0, -1); m.turn(1, 1); m.turn(1, -1); m.press();
  await tick(10);
  assert.equal(knob.values.push, true);
  m.release();
  await tick(10);
  assert.deepEqual(events, [
    `turn ${DIAL_MAPPING[0]} 0 1`, `turn ${DIAL_MAPPING[0]} 0 1`, `turn ${DIAL_MAPPING[0]} 0 -1`,
    `turn ${DIAL_MAPPING[1]} 1 1`, `turn ${DIAL_MAPPING[1]} 1 -1`, 'press push', 'release push',
  ]);
  assert.deepEqual(knob.values, { [DIAL_MAPPING[0]]: 1, [DIAL_MAPPING[1]]: 0, push: false });
  // no repeats were sent: only the one set-up round
  assert.equal(m.sent.length, CONFIRMED_OUT.length);
  assert.doesNotMatch(knob.diagnostics(), /MOCK-0001/);
  assert.match(knob.diagnostics(), new RegExp(`^AvioWeave Knob ${VERSION.replace(/\./g, '\\.')}`));
  await knob.close();
  assert.equal(m.sent.at(-1), pad16('03 ff 01 16'));   // reset on close, like the maker's library
});

test('before the set-up the pretend knob stays silent (like the real one)', async () => {
  const m = createMockKnobster();
  m.turn('inner', 3);
  assert.equal(m.counts.dropped, 3);
  assert.equal(m.counts.events, 0);
});

test('no reply: hello is sent again after the time limit', async () => {
  const m = createMockKnobster({ ignoreHellos: 2 });
  const knob = new Knobster({ usb: m.usb, helloTimeoutMs: 30, setupGapMs: 1 });
  const tries = [];
  knob.addEventListener('noreply', (e) => tries.push(e.detail.attempt));
  await knob.connect();
  assert.deepEqual(tries, [1, 2]);
  assert.equal(knob.counts.hellos, 3);
  assert.equal(m.sent.filter((s) => s === pad16('03 ff 01 01')).length, 3);
  assert.equal(knob.state, 'ready');
  await knob.close();
  const m2 = createMockKnobster({ ignoreHellos: 9 });
  await assert.rejects(new Knobster({ usb: m2.usb, helloTimeoutMs: 10, helloTries: 2 }).connect(), /did not answer/);
});

test('keepAlive off by default; on, it re-sends one set-up line every 100 ms in order', async () => {
  const m = createMockKnobster();
  const knob = new Knobster({ usb: m.usb, setupGapMs: 1, keepAliveMs: 10 });
  assert.equal(knob.keepAlive, false);
  await knob.connect();
  await tick(40);
  assert.equal(m.sent.length, CONFIRMED_OUT.length);
  knob.keepAlive = true;
  await tick(85);
  knob.keepAlive = false;
  const extra = m.sent.slice(CONFIRMED_OUT.length);
  assert.ok(extra.length >= 4, `${extra.length}`);
  assert.deepEqual(extra.slice(0, 4), CONFIRMED_OUT.slice(2, 6));
  const n = m.sent.length;
  await tick(40);
  assert.equal(m.sent.length, n);
  assert.equal(new Knobster({ usb: m.usb }).keepAliveMs, 100);
  await knob.close();
});

test('setChannel sends FF 02 2A ch once and is never sent on its own', async () => {
  const m = createMockKnobster();
  const knob = new Knobster({ usb: m.usb, setupGapMs: 1 });
  await assert.rejects(knob.setChannel(1), /Connect the knob first/);
  await knob.connect();
  assert.ok(!m.sent.some((s) => s.startsWith('04 ff 02 2a')));
  const letters = [];
  knob.addEventListener('channel', (e) => letters.push(e.detail.letter));
  await knob.setChannel(3);
  assert.equal(m.sent.at(-1), pad16('04 ff 02 2a 03'));
  assert.deepEqual(letters, ['D']);
  assert.equal(m.device.mock.channel, 3);
  await knob.close();
});

test('unplug, then reconnect redoes the hello and the set-up', async () => {
  const m = createMockKnobster();
  const knob = new Knobster({ usb: m.usb, setupGapMs: 1 });
  await knob.connect();
  const gone = new Promise((r) => knob.addEventListener('disconnect', (e) => r(e.detail.reason), { once: true }));
  m.unplug();
  assert.equal(await gone, 'lost');
  assert.equal(knob.state, 'closed');
  m.plugIn();
  const before = m.sent.length;
  await knob.reconnect();
  assert.equal(knob.state, 'ready');
  assert.deepEqual(m.sent.slice(before), CONFIRMED_OUT);
  const ev = [];
  knob.addEventListener('turn', (e) => ev.push(e.detail.direction));
  m.turn(1, -1); await tick(10);
  assert.deepEqual(ev, [-1]);
  await knob.close();
});

test('the mock looks like real USB objects (prototype getters, dummy serial)', () => {
  const { device } = createMockKnobster();
  assert.equal(JSON.stringify(device.configurations[0]), '{}');
  assert.ok(Object.getOwnPropertyDescriptor(Object.getPrototypeOf(device), 'vendorId').get);
  assert.equal(device.serialNumber, 'MOCK-0001');
  const ep = device.configurations[0].interfaces[0].alternate.endpoints;
  assert.deepEqual(ep.map((e) => `${e.endpointNumber} ${e.direction} ${e.type} ${e.packetSize}`), ['3 in bulk 16', '4 out bulk 16']);
});

test('wording: stacked on the same center, never concentric or shared shaft', () => {
  const files = ['README.md', 'docs/protocol.md', 'index.html', 'hid.html',
    ...readdirSync(new URL('../src/', import.meta.url)).map((f) => `src/${f}`),
    ...readdirSync(new URL('../demo/', import.meta.url)).map((f) => `demo/${f}`)];
  for (const f of files) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /concentric|shared shaft/i, f);
  }
});
