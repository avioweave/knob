# AvioWeave Knob

AvioWeave Knob. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a collection
of open-source libraries that connects physical flight simulator hardware to web browsers, enabling cross-platform
cockpit integration without manufacturer-specific desktop software.

This library reads a small USB knob box straight from a web page: two knobs stacked on the same center, a smaller
**top knob** that also pushes in as a **button**, and a larger **bottom knob** under it. It turns the device's raw reports into plain events
(`turn` with +1 or -1 per click, `button` pressed or released) through a mapping table you can edit or *teach*, and
it shows you every raw report so you can see exactly what the hardware says. Plain JavaScript modules (WebHID, with a
Gamepad API fallback), no dependencies, no build step. **Input only:** the library never sends anything to the device.

Written for the **Sim Innovations Knobster**. Not made, endorsed or supported by Sim Innovations; the name is used
only to say which hardware this was written for.

> Status: 0.1.0, early. **A real Knobster is confirmed not to be a HID device**, so this library cannot read it
> yet. In Chrome on macOS its vendor-specific interface opens and claims fine over WebUSB, but polling its IN
> endpoint gives no data while the knobs are turned or pressed (see "Seen on a real knob"). That confirms it needs
> start-up/configuration messages first. Those are now written up in [docs/protocol.md](docs/protocol.md) but not yet
> tried on a real knob or built into the library (see "Will the browser see it?"). The library itself works
> with any HID knob box and is tested against pretend (mock) knobs. There are several Knobster versions (older, V2,
> do-it-yourself), and another version may describe itself differently.

## What the knob is

In a real airplane the cockpit is full of round knobs: one to tune the radio, one to set the heading bug, one to
set the altimeter. Many of them are **dual knobs**: two knobs stacked on the same center, a smaller one on top of a
larger one. On a radio, the larger knob changes the whole megahertz (118, 119, 120 ...) and the smaller top knob the
decimals (.025, .050 ...). Pushing the top knob in often does a third job, like swapping the active and standby
frequency.

The device is one such pair of knobs on a small box. In flight simulators it is used next to a touch screen full of pretend
instruments: you touch (or click) the knob you want on the screen, then turn the real knob, which feels far more
like flying than dragging with a mouse. The knobs have no end stop: they click round and round forever, and each
click is one step. The box knows nothing about radios or airplanes; it only says "bottom knob, one click clockwise".
Your page decides what that click means. The demo just counts clicks and turns a picture.

### A tour of the controls, for people who have never flown

The library calls the two knobs **`inner`** and **`outer`**: `inner` is the smaller **top** knob and `outer` is the
larger **bottom** knob under it (seen from above, the top knob sits inside the bottom knob's edge). These are only
labels; they say nothing about how the inside is built.

| Control | What you do | What the library reports |
| --- | --- | --- |
| **Bottom knob** (larger; `outer`) | Turn it; it clicks at each step | `turn` `{ control: 'outer', delta: +1 }` per clockwise click, `-1` counter-clockwise |
| **Top knob** (smaller; `inner`) | Turn it; it clicks at each step | `turn` `{ control: 'inner', delta: ±1 }` |
| **Push** | Press the top knob in | `button` `{ control: 'push', pressed: true }`, then `false` when you let go |

There are **no lights, screens or motors** on it (confirmed by the owner of the test unit, and none of the sources
mention any), so there is nothing to send to it. The mounting screws and the USB-C cable are the whole kit.

## Seen on a real knob

One real Knobster, described by its owner and then plugged into a Mac and read in Chrome with the AvioWeave USB
tester's WebUSB tab: first **Describe only** (the browser's copy of the USB descriptors), then open, claim and poll.
Nothing was ever sent to the device.

- **The controls**, in the owner's words: it "has 2 rotary dials and a center button", and "knobs are centered on
  top of each other, but i doubt they share the same shaft, as the top knob can be pressed in to click a button".
- **Ids and maker:** vendor **0x16D0**, product **0x0E8A**, manufacturer string "Sim Innovations B.V.".
- **Device:** class 0x00 (the class is defined per interface), USB 2.0.0, device version 1.0.0, 1 configuration.
- **Interface 0:** class / subclass / protocol **0xFF / 0xFF / 0xFF**: vendor specific. There is no HID interface.
- **Endpoints:** bulk IN **0x83** and bulk OUT **0x04**, **16 bytes** each.
- **WebHID:** turning the knobs showed nothing in the tester's WebHID tab.
- **WebUSB open and claim:** open, select configuration 1 and claim interface 0 all succeed in Chrome on macOS; the
  endpoint list shows endpoint 3 IN, bulk, 16 bytes.
- **Polling gives no data:** reading `transferIn(3, 16)` every 50 ms returned **0 packets** while both knobs were
  turned and the top knob pressed. That confirms the knob needs the start-up/configuration messages first; it does
  not send anything on its own.

So the knob is **not a HID game controller**: WebHID can't read it and the Gamepad API won't see it. These facts
match what public sources said (below), except that the vendor-specific class sits on the interface rather than on
the whole device.

## Will the browser see it?

No, not as a HID device: see "Seen on a real knob" above. This section keeps the reasoning that led there.

- **The first guess** (from the owner): small sim-hardware makers often build on Arduino-style boards running a
  joystick program, which show up as an ordinary USB game controller. A web page can read those with WebHID (or the
  Gamepad API) and no driver. This library is written for that case, and it reads whatever layout the device
  describes, so it does not need to know the bytes in advance.
- **What public sources said**, now confirmed on a real knob: it enumerates as USB `16d0:0e8a`, vendor specific,
  with two *bulk* endpoints and no HID interface (linux-hardware.org's device page; AeroCommons' bench article). A
  vendor-specific device is not a game controller: **WebHID will not list it and the Gamepad API will not see it.**
  AeroCommons also reports that it stays silent until the computer sends it a start-up sequence (the silence is now
  seen on our unit: polling gives no data) and then keeps re-sending a configuration message about every 0.9 seconds. Sim
  Innovations publishes a Windows library for it (libknobster) but no protocol document; the facts we read from that
  library are in [docs/protocol.md](docs/protocol.md).
- **The demo settles it in one click.** If **Connect knob** and then **Show every HID device** do not list the knob,
  click **Is it a plain USB device? (read only)**. It lists every USB device (WebUSB) and prints the chosen one's
  descriptors (vendor, product, class, interfaces, endpoints), which the browser already knows *without opening the
  device*. Nothing is opened, claimed or sent.

The real knob is vendor-specific, so this library cannot read it as it stands: that needs WebUSB plus
the start-up and configuration messages. Those messages are now written up in [docs/protocol.md](docs/protocol.md),
read from Sim Innovations' own libknobster, whose README says "There is no license in place. You can use this
software as you please." They have not been tried on a real knob yet, and the library does not send them yet. An older Knobster and the do-it-yourself version also exist (Sim Innovations' KnobFS
page says KnobFS works only with the "Knobster V2", "not ... the old and the DIY Knobster"), and they may describe
themselves differently. Write down which one you have.

The read-only USB look in this demo (**Is it a plain USB device? (read only)**) and the USB tester's **Describe
only** are safe to run on any unit: they read only what the browser already knows.

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Tested hardware

Written for the Sim Innovations Knobster (sold today as "Knobster V2"; the label on the test unit has not been
checked yet). Published USB id `0x16D0:0x0E8A` (`16d0` is the MCS Electronics vendor id, which MCS shares out to
small makers; linux-hardware.org names the subsystem "Sim Innovations").

| System | Status |
| --- | --- |
| macOS + Chrome | **Descriptors read, interface claimed, IN endpoint polled** (WebUSB, nothing sent): vendor-specific, not HID, so this library can't read the knob yet. Polling gives no data while turning or pressing: the device waits for start-up messages we don't have. See "Seen on a real knob". |
| Windows + Chrome/Edge | Not yet tested on real hardware. |
| Linux + Chrome | Not yet tested on real hardware. |

### Hands-on test (for another unit or version)

Quit Air Manager, Air Player, KnobFS/KnobXP and any other program that may hold the knob first.

1. Serve the repo (`python3 -m http.server 8000`) and open `http://localhost:8000/` in Chrome.
2. Click **Connect knob**. Is the knob in the chooser's list? If yes, pick it; a card appears. Click **Ask the
   device** and **Copy report**, and paste the text back.
3. If it was not in the list: click **Show every HID device**. Is it there now (under any name)? If yes, pick it
   and do the same as step 2.
4. If it is still not there: click **Is it a plain USB device? (read only)**, pick the knob, and paste back the
   text that appears under the buttons. (This settles "vendor specific" versus HID.)
5. Only if a card appeared: turn the **bottom knob** three clicks clockwise, then three counter-clockwise; do the
   same with the **top knob**; press the top knob in and let go once. Then click **Copy report** again and paste it: the
   raw report lines show which buttons or axes each move uses.
6. If the clicks land on the wrong control, use **Teach** for each row and follow the yellow prompt. Write down
   what it learned.
7. Reload the page, click **Use as game controller instead**, and turn the knob. Does a "(game controller)" card
   appear? Write down its name line from the log.
8. Tell us which Knobster you have (V2, older, or DIY), and the computer and browser you used.

## Try the demo

Serve `index.html` through any web server (static files, relative paths):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

Click **Try without hardware** for a pretend knob with on-screen buttons (Bottom ⟲ ⟳, Top ⟲ ⟳, Push), or add
`?mock=1` to the address for a pretend knob behind the **Connect** button (the same code path as a real one). The
pretend knob's HID description is **made up** (8 one-bit buttons in report 1); it is replaced once the real one has
been read.

Each connected knob gets a card with:

- **The picture**, seen from above: the larger bottom knob and the smaller top knob turn one notch per click; the
  top knob lights green while pushed in.
- **Mapping**: which button (or axis) is each control, with **Teach**, lists to pick from, and **Back to the default
  guess**.
- **Lab**: **Ask the device** prints the vendor and product ids and the full HID description, item by item (bit
  range, data or padding, usages, logical range; the same format as the AvioWeave switch panel's lab); **Raw
  reports** shows every input report live; **Copy report** puts the description, the mapping, the last 60 raw
  reports and the library log on the clipboard.

There is no "read back" button on purpose. Asking a device for a feature report once stalled an AvioWeave panel
on macOS Chrome until it was unplugged; this device has nothing to read back anyway, so the page never asks.

## Install

The package name is **`@lewismoten/avioweave-knob`**. It is plain ES modules with no build step, so you can also copy
the `src/` folder into your project, or install straight from GitHub (it is not on the npm registry):

```sh
npm install github:lewismoten/avioweave-knob
```

```js
import { Knobs } from '@lewismoten/avioweave-knob';
```

## Connect and read the knob

```js
import { Knobs } from './src/index.js';

const knobs = new Knobs();
connectButton.onclick = async () => {                  // browsers only show a chooser after a click
  const knob = await knobs.connect();                  // pick the knob in Chrome's window
  knob.addEventListener('turn', (e) => console.log(e.detail.control, e.detail.delta));    // 'outer', 1
  knob.addEventListener('button', (e) => console.log(e.detail.control, e.detail.pressed)); // 'push', true
  knob.addEventListener('raw', (e) => console.log(e.detail.reportId, e.detail.hex));      // every report
};
knobs.reconnect();                                     // next visit: reopens allowed knobs, no clicks at all
```

## API in short

- `new Knobs(options)`: finds knobs. Options: `mapping` (start table), `filters` (extra WebHID filters), `hid`,
  `gamepads`, `gamepadMatch` (RegExp or function choosing Gamepad API controllers; default every one).
  - `connect()` shows the chooser (any USB game controller); `connect({ any: true })` lists every HID device
  - `reconnect()`, `useGamepad()` / `stopGamepad()`, `forget(knob)`, `forgetAll()`
  - `devices` lists the open knobs; events `connect`, `disconnect`, `error`; `Knobs.support()` → `{ hid, gamepad, secure }`
- A knob (`Controller`):
  - `id` (`knob 1` …), `number`, `source` (`'hid'` or `'gamepad'`), `hidDevice`, `layout`, `frame` (`{ buttons, axes }`)
  - events `turn` `{control, delta}`, `button` `{control, pressed}`, `control` (both), `input` (every decoded
    report), `raw` `{time, reportId, bytes, hex}`, `teach` `{control, step, prompt}`, `log`, `disconnect`
  - `values` (`{ inner: clicks so far, outer: clicks so far, push: true/false }`), `rawLog` (last 200 reports)
  - `mapping`, `setMapping(name, entry)`, `setMappings(table)`, `resetMapping()`, `teach(name)`, `cancelTeach()`
  - `diagnostics()` (the Copy report text), `close()`, `forget()`, `userData`
- `createMockKnobs(n)`: pretend knobs for tests (`turn(knob, steps)`, `push(down)`, `press`, `release`, `click`,
  `raw`, `asGamepad`, `unplug`, `plugIn`, `counts`).
- `describeUsbDevice(usbDevice)`: the read-only USB description text.
- Pure helpers: `inputLayout`, `decodeInputReport`, `encodeInputReport`, `describeDevice`, `layoutSummary`
  (hid-layout.js); `controlEvents`, `axisSteps`, `findMovedAxis` (mapping.js); `gamepadFrame` (gamepad.js).

### The mapping table

Nobody has published this device's layout, so the default is a guess based on how hobby knob boxes usually work:
each click is a short press of a button, one button per direction.

| Control | Default guess |
| --- | --- |
| `inner` | button 1 = clockwise, button 2 = counter-clockwise |
| `outer` | button 3 = clockwise, button 4 = counter-clockwise |
| `push` | button 5 |

```js
knob.setMapping('outer', { type: 'buttons', cw: 7, ccw: 8 });
knob.setMapping('inner', { type: 'axis', axis: 'Dial', invert: false });   // a knob that counts on an axis
await knob.teach('outer');      // or: turn it one click each way when prompted
```

A knob that reports as a counting axis (some joystick programs do this) works too: each change of the axis value is
counted as clicks, and a jump from the top of the range back to the bottom counts as one step forward.

## Browser support

| Browser | Knob |
| --- | --- |
| Chrome, Edge (desktop) | yes, if the knob is a HID device (WebHID); the read-only USB look needs WebUSB, also Chrome/Edge |
| Firefox, Safari | Gamepad API path only, if the knob is a game controller; the pretend knob always works |

WebHID needs a **secure context**: `https://…` or `http://localhost`, and a click the first time. On Linux your
user needs permission to open the device (a udev rule for the device's vendor and product id, then replug).

## How it works

Every USB HID device carries a *report descriptor*: a small table that says "my reports are 1 byte long; bits 0-7
are buttons 1 to 8", or "the first 16 bits are an X axis from 0 to 1023". Chrome hands that table to the page as
`HIDDevice.collections`. The library walks it (Generic Desktop usages X, Y, Z, Rx, Ry, Rz, Slider, Dial, Wheel
become named axes scaled to 0-1; Button page usages become button numbers starting at 1), decodes every input report
from it, and then runs the mapping table over the result. That is the standard USB HID format, nothing specific to
this product, so the same code reads any layout a batch of devices happens to use.

### Research findings (with how sure we are)

| Fact | Confidence | Source |
| --- | --- | --- |
| Two rotary knobs (outer and inner) with a push button | High | Sim Innovations product page and user manual |
| Two knobs stacked on the same center: a smaller top knob that pushes in as the button, a larger knob under it | High | owner's unit |
| Connects by USB-C (USB 2.0 or 3.x), cable 1.5 m included, "no need for installing additional drivers" | High | user manual, product page |
| No Bluetooth or wireless | High (no source mentions any; cable only) | product page, box contents lists |
| No lights or other outputs | High | owner of the test unit; no source mentions any |
| USB id `16d0:0e8a`, manufacturer "Sim Innovations B.V." | High | owner's unit (also linux-hardware.org, AeroCommons) |
| Device class 0x00 (per interface), USB 2.0.0, device version 1.0.0, 1 configuration | High | owner's unit |
| Interface 0 class/subclass/protocol `ff/ff/ff` (vendor specific), bulk endpoints IN `0x83` / OUT `0x04`, 16-byte packets, **not HID** | High | owner's unit (also AeroCommons, linux-hardware.org) |
| Turning the knobs shows nothing in WebHID | High | owner's unit |
| Sends nothing on its own: interface claims fine, but polling the IN endpoint gives no data while turning or pressing | High | owner's unit |
| Needs a start-up sequence and a repeating configuration message from the computer before it sends anything | Medium-high (the silence is seen on the owner's unit; the messages themselves are from one bench article) | AeroCommons, owner's unit |
| Vendor library speaks of "minor"/"major" dial CW/CCW and button pressed/released events, and a channel A to P | High (vendor header file) | libknobster `libknobster.h` |
| Older Windows 7 installs miss the "necessary USB drivers" (suggests the generic WinUSB driver) | Low (our reading of the FAQ) | user manual FAQ |
| An older Knobster and a DIY Knobster exist and differ from V2 | Medium | Sim Innovations KnobFS wiki page |
| How the test unit describes itself to Chrome | High: see "Seen on a real knob" | owner's unit |

### Sources

Read on 2026-12-27. No code was copied from any of them.

- Sim Innovations, [Knobster product page](https://siminnovations.com/knobster/) and
  [shop page](https://siminnovations.com/shop/knobster/): dual rotary encoder with push button, box contents (USB-C
  cable 1.5 m, 4 M2.9 screws), libknobster link, DIY version, third-party apps, "We would love other applications to
  use the Knobster".
- Sim Innovations docs, [Knobster user manual](https://docs.siminnovations.com/knobster/user_manual/): USB-C, USB 2.0
  or 3.x, no drivers, outer (big) knob and inner (small) knob roles, push on the inner knob, Windows 7 FAQ.
- Sim Innovations, [libknobster](https://github.com/SimInnovations/libknobster) (GitHub; its README's License
  section says, verbatim, "There is no license in place. You can use this software as you please."): the event names
  and channel A-P in `libknobster.h`, "only the Windows platform is supported", and the USB protocol facts in
  [docs/protocol.md](docs/protocol.md), read from its x64 DLL (facts only, no code).
  Its x64 DLL was studied but not run.
- Sim Innovations wiki, [KnobFS](https://siminnovations.com/wiki/index.php/KnobFS): "only compatible with the
  Knobster V2 ... not compatible with the old and the DIY Knobster".
- linux-hardware.org, [device 16d0:0e8a "MCS Knobster"](https://linux-hardware.org/?id=usb%3A16d0-0e8a): USB id,
  class `ff-ff-ff`, no Linux kernel driver.
- AeroCommons, [Knobster V2 Encoder Drives pyEfis on a Linux Bench](https://aerocommons.org/articles/2026-10-14-knobster-zero-events-linux-efis/)
  (article text CC BY-NC-SA 4.0; only facts were used): vendor class, bulk endpoints, packet size, the need for a
  start-up sequence and a repeating configuration message.
- USB-IF, *Device Class Definition for HID 1.11* and *HID Usage Tables*: report descriptors, usage pages.
- Chrome for Developers, [Connecting to uncommon HID devices](https://developer.chrome.com/docs/capabilities/hid)
  (WebHID) and [Access USB Devices on the Web](https://developer.chrome.com/docs/capabilities/usb) (WebUSB device
  descriptors without opening).
- Chromium, `device/gamepad` (BSD-3-Clause): the Gamepad API's axis order.

**White room.** Only public documentation, product pages and permissively licensed or license-free public facts were
read. No GPL code was opened: the AeroCommons article links its decoder in MakerPlane's FIX-Gateway, which is
GPL-licensed, so we did not open it. The knob's start-up messages come from Sim Innovations' own libknobster instead,
whose README says "There is no license in place. You can use this software as you please." Its DLL was studied for
facts only (byte values, field order, sizes, time limits); no code was copied, and none of the libusb (LGPL) code the
DLL contains was used. We did not look at Sim Innovations' drivers or firmware, and we did not capture the device's
USB traffic.

## Tests

```sh
npm test                                   # = node --test test/: library against pretend knobs
node test/browser-demo.mjs URL [shotsdir]  # demo page test with Playwright (pretend knob, lab, Teach, ?mock=1,
                                           # Gamepad fallback, USB look); needs Playwright installed
```

## License

MIT, see [LICENSE](LICENSE).
