<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" height="32" alt="AvioWeave" align="left"></a>

# AvioWeave Knob

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


![AvioWeave Knob: From browser to cockpit. A black box with two stacked knobs and a USB-C port.](docs/social-preview-640.jpg)

AvioWeave Knob. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a collection
of open-source libraries that connects physical flight simulator hardware to web browsers, enabling cross-platform
cockpit integration without manufacturer-specific desktop software.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/ All AvioWeave libraries: https://github.com/avioweave and https://avioweave.github.io/

This library reads a **Sim Innovations Knobster V2** straight from a web page over **WebUSB**: two knobs stacked on
the same center, a smaller **top knob** that also pushes in as a **button**, and a larger **bottom knob** under it.
Click **Connect knob**, pick the knob, and the page gets plain events: `turn` (which knob, +1 or -1 per click),
`press` and `release`, and the knob's `channel` letter. Plain JavaScript modules, no dependencies, no build step.

The Knobster is not a HID device, and it stays silent until the computer says hello and tells it which pins are
dials and which pin is the button, so this library sends it a short start-up (see [docs/protocol.md](docs/protocol.md)).
It sends nothing else unless you ask (`setChannel`, or the optional `keepAlive` repeats).

Written for the **Sim Innovations Knobster V2**. Not made, endorsed or supported by Sim Innovations; the name is used
only to say which hardware this was written for. The library also still has a HID part (with a lab page,
`hid.html`) for other knob boxes that show up as USB game controllers.

> Status: 0.2.1. **Works on a real Knobster V2 in Chrome on macOS**: the start-up reply, turns of both knobs in both
> directions and the button press and release were all seen (see "Seen on a real knob"). Windows and Linux are not
> tested yet. There are several Knobster versions (older, V2, do-it-yourself); only the V2 has been tried.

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

### Not just for airplanes

Nothing about the knob is tied to flying. It is two endless knobs and a push button, and this library turns them into
plain `turn`, `press` and `release` events, so you can use it for just about anything you can put your mind to:

- scrub through a video or an audio track, with the big knob for seconds and the small knob for single frames
- set a volume, a brightness or a color, coarse on the bottom knob and fine on the top
- zoom and pan a map, a photo or a 3D view
- step through slides, a playlist, or a long list, and push to pick
- tune a synthesizer or a sound effect, or nudge values while you are designing something
- drive a game: aim, steer, select, fire

The airplane words in this README (radios, heading bugs) are only there because that is where the knob came from.

### A tour of the controls, for people who have never flown

The library calls the two knobs **`inner`** and **`outer`**: `inner` is the smaller **top** knob and `outer` is the
larger **bottom** knob under it (seen from above, the top knob sits inside the bottom knob's edge). These are only
labels; they say nothing about how the inside is built.

| Control | What you do | What the library reports |
| --- | --- | --- |
| **Bottom knob** (larger; `outer`) | Turn it; it clicks at each step | `turn` `{ dial: 'outer', device: 1, direction: 1 }` per clockwise click, `direction: -1` counter-clockwise |
| **Top knob** (smaller; `inner`) | Turn it; it clicks at each step | `turn` `{ dial: 'inner', device: 0, direction: ±1 }` |
| **Push** | Press the top knob in | `press` `{ button: 'push', pin: 4 }`, then `release` when you let go |
| **Channel** | Set on the knob (A to P) | `channel` `{ channel: 0, letter: 'A' }` once the knob has answered |

There are **no lights, screens or motors** on it (confirmed by the owner of the test unit, and none of the sources
mention any). The mounting screws and the USB-C cable are the whole kit.

## Seen on a real knob

One real Knobster V2, described by its owner and then plugged into a Mac and read in Chrome with the AvioWeave USB
tester's WebUSB tab. The device's serial number is deliberately not written down anywhere.

- **The controls**, in the owner's words: it "has 2 rotary dials and a center button", and "knobs are centered on
  top of each other, but i doubt they share the same shaft, as the top knob can be pressed in to click a button".
- **Clicks per turn:** both knobs have 12 ridges and click into **16 positions per full turn** (22.5 degrees per
  click), as counted by the owner. One click is one `turn` event, so 16 events make one full turn.
- **Ids and maker:** vendor **0x16D0**, product **0x0E8A**, manufacturer string "Sim Innovations B.V.".
- **Device:** class 0x00 (the class is defined per interface), USB 2.0.0, device version 1.0.0, 1 configuration.
- **Interface 0:** class / subclass / protocol **0xFF / 0xFF / 0xFF**: vendor specific. There is no HID interface,
  and turning the knobs shows nothing in WebHID.
- **Endpoints:** bulk IN **0x83** (endpoint 3) and bulk OUT **0x04**, **16 bytes** each.
- **Silent until set up:** open, select configuration 1 and claim interface 0 all succeed, but polling endpoint 3
  gives no data while the knobs are turned, until the start-up below is sent.
- **The start-up works** (Chrome on macOS, tester 0.1.5): after a hello, the knob answered within about 4 ms with
  `0b ff 09 02 07 00 07 05 05 00 02 03`: channel **A**, 2 dial slots. After the set-up round (sent once, lines about
  20 ms apart) it reported:
  - turns of **both knobs in both directions**: the top knob is dial 0 and the bottom knob is dial 1 (checked by
    hand), `0b` clockwise and `0c` counter-clockwise; every click is its own message;
  - the **button press and release** (top knob pushed in).
- **One set-up round is enough, for a while at least:** with no repeats at all, the knob kept reporting turns and
  presses for several minutes. The maker's library repeats the set-up every 100 ms anyway; this library can do the
  same (`keepAlive`), but it is off by default. Whether the set-up survives the computer sleeping or an unplug is not
  known, so the library always redoes the hello and the set-up on every connect and reconnect.
- **Junk after the count:** each IN packet starts with a count of the bytes that matter; the rest of the 16 bytes
  is stale junk left over from earlier packets, and the library ignores it.

Full byte-level notes: [docs/protocol.md](docs/protocol.md), section 11.

## How it talks to the knob

WebUSB, in this order (the same steps that worked on the real knob):

1. `open()`, `selectConfiguration(1)`, `claimInterface(0)`, then keep reading 16-byte packets from endpoint 3.
2. Send **hello**; wait up to 3 seconds for the knob's reply, and say hello again if none came (as the maker's
   library does). The reply gives the **channel** and the number of dial slots.
3. Send the **set-up round** once: a reset, the four dial pins, the button pin and the two dials.
4. Turn every message from the knob into an event.

Each USB packet is a count byte plus up to 15 bytes of a byte stream; the stream is cut into frames (`FF`, length,
payload, with any `FF` in the payload sent twice). The library joins packets, so a frame split across packets or
several frames in one packet both work. The bytes come from Sim Innovations' own libknobster, whose README says
"There is no license in place. You can use this software as you please."; see [docs/protocol.md](docs/protocol.md).

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Tested hardware

Written for the Sim Innovations Knobster V2. USB id `0x16D0:0x0E8A` (`16d0` is the MCS Electronics vendor id, which
MCS shares out to small makers; linux-hardware.org names the subsystem "Sim Innovations").

| System | Status |
| --- | --- |
| macOS + Chrome | **Works** (WebUSB): start-up reply, turns of both knobs both ways, button press and release, one set-up round kept it reporting for several minutes. See "Seen on a real knob". The library's own Connect flow sends exactly the bytes that worked there. |
| Windows + Chrome/Edge | Not yet tested on real hardware. Windows may need the WinUSB driver for the knob before Chrome can open it. |
| Linux + Chrome | Not yet tested on real hardware. Needs a udev rule giving your user access to `16d0:0e8a`, then replug. |

## Try the demo

Live demo: **https://avioweave.github.io/knob/** (Chrome or Edge; WebUSB needs a secure page).

Or serve the folder through any web server (static files, relative paths) and open it in Chrome or Edge:

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

Quit Air Manager, Air Player, KnobFS/KnobXP and any other program that may hold the knob, then click **Connect
knob** and pick the Knobster. The page shows:

- **The picture**, seen from above: the larger bottom knob and the smaller top knob turn one notch per click (a short
  arrow shows the last turn), and the top knob lights green while pushed in.
- **Channel**, **Top knob** and **Bottom knob** click counts (+ = clockwise), and **Push** up/down.
- **Event log**: the hello reply bytes, the channel, and every turn (with its dial number), press and release.
  **Copy report** puts a plain-text report on the clipboard (no serial number).
- **Keep re-sending the set-up**: turns on `keepAlive` (off by default).

No knob? Click **Try without hardware** for a pretend knob with on-screen buttons, or add `?mock=1` for a pretend
knob behind **Connect knob** (the same code path as a real one). The pretend knob answers with the same bytes as the
real one. A page that was allowed a knob before reopens it on load, without a click, and redoes the start-up.

`hid.html` is the older HID lab, for other knob boxes that show up as USB game controllers (mapping table with
Teach, raw reports, Gamepad API fallback, and a read-only USB description).

## Install

The package name is **`@avioweave/knob`**. It is plain ES modules with no build step, so you can also copy
the `src/` folder into your project.

```js
import { Knobster } from '@avioweave/knob';
```

## Connect and read the knob

```js
import { Knobster } from './src/index.js';

const knob = new Knobster();                       // { keepAlive: false } by default
connectButton.onclick = async () => {              // browsers only show a chooser after a click
  await knob.connect();                            // chooser, open, hello, reply, set-up; resolves when ready
  console.log(knob.letter);                        // 'A'
};
knob.addEventListener('turn', (e) => console.log(e.detail.dial, e.detail.direction));   // 'outer', 1
knob.addEventListener('press', () => console.log('pushed in'));
knob.addEventListener('release', () => console.log('let go'));
knob.addEventListener('channel', (e) => console.log(e.detail.letter));
knob.reconnect();                                  // next visit: reopens an allowed knob, no click
```

## API in short

- `new Knobster(options)`: options `usb` (default `navigator.usb`), `keepAlive` (default `false`),
  `helloTimeoutMs` (3000), `helloTries` (no limit), `setupGapMs` (20), `keepAliveMs` (100), `dialMapping`.
  - `connect()` shows the chooser (only `16d0:0e8a`) and opens the picked knob; `open(usbDevice)`; `reconnect()`
  - every open always does the full start-up: hello, wait for the reply (hello again every 3 s), set-up round
  - `close()` sends the reset message (as the maker's library does), releases and closes
  - `setChannel(ch)`: sends `FF 02 2A ch` once (0 = 'A' .. 15 = 'P'). Never sent on its own; not yet tried on a
    real knob, and the knob sends no confirmation
  - `keepAlive` (read/write): re-send one set-up line every 100 ms, like the maker's library
  - `state` (`closed`, `opening`, `waiting`, `ready`), `channel`, `letter`, `slots`, `hello` (the parsed reply),
    `values` (`{ inner, outer, push }`), `rawLog`, `counts`, `diagnostics()`, `device`
  - events: `turn` `{ dial, device, direction }`, `press` / `release` `{ button, pin }`, `channel`
    `{ channel, letter, from }`, `hello`, `ready`, `noreply` `{ attempt }`, `status` `{ state, text }`, `raw` (each
    IN packet), `sent` (each OUT packet), `message` (each decoded frame), `log`, `error`, `disconnect`
- `DIAL_MAPPING`: `{ 0: 'inner', 1: 'outer' }` (seen on a real knob). `BUTTON_PIN` = 4.
- `createMockKnobster(options)`: a pretend `navigator.usb` with one pretend knob (`turn(dial, steps)`, `press`,
  `release`, `click`, `unplug`, `plugIn`, `sent`, `counts`); options `channel`, `slots`, `replyDelayMs`,
  `ignoreHellos`. Its USB objects use prototype getters like real ones; its serial number is a dummy.
- Pure helpers: `encodeFrame`, `streamPackets`, `framePackets`, `FrameDecoder`, `parseHelloReply`,
  `decodeMessage`, `setupPayloads`, `setChannelPayload`, `channelLetter`.
- The HID part (`Knobs`, `Controller`, `createMockKnobs`, `describeUsbDevice` and the HID helpers) is as in 0.1.0
  apart from the 0.2.1 shared site fix below; see the source comments and `hid.html`.

### Shared site permissions (0.2.1)

Every AvioWeave demo lives on the same web address, so Chrome hands each demo page the devices allowed on any of
them: a yoke, rudder pedals, a throttle quadrant, panels. The Knobster part only ever reopens a `16d0:0e8a` knob.
The HID part's chooser takes any game controller, so `Knobs` now remembers the devices picked on its own chooser
(vendor:product, in `localStorage` under `avioweave-knob:picked`) and only those are reopened on load, reopened when
plugged back in, or dropped by **Forget all** (`forgetAll()`). Other demos' devices are never opened or forgotten.
Up to 0.2.0, `reconnect()` opened every allowed device and Forget all dropped every permission of the site. A knob
box allowed before 0.2.1 needs one more pick in the chooser.

## Browser support

| Browser | Knobster |
| --- | --- |
| Chrome, Edge (desktop) | yes (WebUSB) |
| Firefox, Safari | no WebUSB; the pretend knob still works |

WebUSB needs a **secure context**: `https://…` or `http://localhost`, and a click the first time.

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
| Needs a start-up (hello, then a set-up round) before it sends anything; one round kept it reporting for several minutes, no repeats needed in that time | High | owner's unit, libknobster |
| Top knob = dial 0, bottom knob = dial 1; `0b` clockwise, `0c` counter-clockwise; button pin 4 | High | owner's unit |
| Vendor library speaks of "minor"/"major" dial CW/CCW and button pressed/released events, and a channel A to P | High (vendor header file) | libknobster `libknobster.h` |
| Older Windows 7 installs miss the "necessary USB drivers" (suggests the generic WinUSB driver) | Low (our reading of the FAQ) | user manual FAQ |
| An older Knobster and a DIY Knobster exist and differ from V2 | Medium | Sim Innovations KnobFS wiki page |
| How the test unit describes itself to Chrome, and what it sends | High: see "Seen on a real knob" | owner's unit |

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
DLL contains was used. We did not look at Sim Innovations' drivers or firmware. The only traffic we looked at is
our own, between the browser and the owner's knob.

## Tests

```sh
npm test                                      # = node --test test/: library against pretend knobs
node test/browser-knobster.mjs URL [shotsdir] # Knobster demo page with Playwright (?mock=1 Connect, events,
                                              # keep-alive, Copy report, no page scrolling at 1440x760 / 1280x700)
node test/browser-hid-lab.mjs URL [shotsdir]  # HID lab page (pretend knob, Teach, Gamepad fallback, USB look)
```

## License

MIT, see [LICENSE](LICENSE).
