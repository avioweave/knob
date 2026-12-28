# Knobster V2 USB protocol: fact sheet

Facts about how a computer talks to a Sim Innovations **Knobster V2** (USB `16d0:0e8a`), as read from Sim Innovations'
own Windows library, libknobster (x64 `libknobster.dll`, see Sources). This page lists facts only, in our own words
and tables. It contains no code from that library, no disassembly and nothing from libusb, which the DLL contains.

**Status: the start-up, the hello reply, the set-up round and every event below have now been seen on a real Knobster
V2** (Chrome on macOS, through the AvioWeave USB tester's WebUSB tab: open, `selectConfiguration(1)`,
`claimInterface(0)`, then `transferIn(3, 16)` in a loop). Section 11 lists exactly what was seen. Every row says how
sure we are:

- **Seen on a real knob**: sent to or received from the owner's Knobster V2 and it behaved as described.
- **Read**: read directly from the maker's library (a byte value, a field position, a time limit).
- **Inferred**: our interpretation of what was read (a field's meaning or a name). It may be wrong.
- **Unknown**: the library doesn't say.

All numbers are hexadecimal unless written as milliseconds (ms) or as plain counts.

## 1. Layers at a glance

| Layer | What it is | Confidence |
|---|---|---|
| USB | Vendor-specific interface 0, bulk OUT `0x04`, bulk IN `0x83`, 16-byte transfers both ways | Seen on a real knob (also Read: the library's device table holds `16d0`, `0e8a`, `04`/16, `83`/16) |
| Packet | Each 16-byte transfer = 1 count byte + up to 15 bytes of a continuous byte stream | Seen on a real knob |
| Frame | The stream is cut into frames: `FF`, length, payload. Any `FF` inside the payload is sent twice | Seen on a real knob (frames); the doubled `FF` is Read only (no real message contained one) |
| Message | Payload byte 0 = message id, then fields for that id | Read |

There is **no checksum, CRC, counter or sequence number** at any layer. Read.

The library treats the knob as a small input board with numbered pins. Two "dial" devices (rotary encoders) are
each built from two pins, and the push button is a single pin. The computer tells the knob which pin does what, and
the knob reports dial steps and button changes. That configuration is what gets re-sent over and over (section 6).
Read (the meaning of "pin" and "device" is Inferred from how the fields are used).

## 2. USB packets

| Item | Value | Confidence |
|---|---|---|
| OUT transfer (computer to knob) | Always 16 bytes to endpoint `0x04` | Read |
| OUT byte 0 | Number of stream bytes that follow, 1 to 15 (`01`-`0F`) | Read |
| OUT bytes 1..count | The next stream bytes, in order | Read |
| OUT bytes after the count | Not meaningful. The maker's library leaves whatever was in memory there; we send `00` | Seen on a real knob (zero padding worked) |
| When OUT is sent | Only when there are queued stream bytes; at most one OUT transfer per poll | Read |
| IN transfer (knob to computer) | 16-byte bulk read from `0x83` | Read |
| IN byte 0 | Number of stream bytes that follow | Read |
| IN bytes 1..count | Stream bytes, in order. **The bytes after the count are stale junk and must be ignored**: the real knob leaves old bytes there, e.g. the event packet `04 ff 02 0b 00` arrived as `04 ff 02 0b 00 00 04 ec 04 00 f0 9f aa 10 3f ...` | Seen on a real knob |
| An IN transfer with 0 bytes received | Nothing to do | Read |
| Transfer time limit | 1 ms for both directions. A time-out is normal ("no data yet") and not an error | Read |
| Any other USB error | Library reports `ERROR_TRANSFER` ("Lost connection") and restarts its start-up state | Read |
| Receive buffer | 78 bytes each way. If an IN packet doesn't fit, its bytes are discarded with a log line | Read |
| Poll rhythm | Each `libknobster_poll` call does one IN read, then at most one OUT write, then the protocol logic. The maker's example calls poll about every 1 ms | Read |

A frame can be split across packets, and one packet can carry the end of one frame and the start of the next. The
receiver must join stream bytes before looking for frames. Read.

## 3. Frames

| Byte | Meaning | Confidence |
|---|---|---|
| 0 | `FF`: start of frame | Read |
| 1 | Length L: the number of payload bytes **as sent**, counting both copies of any doubled `FF`. Never `FF` | Read |
| 2 .. 1+L | Payload. A payload byte equal to `FF` is sent as `FF FF` | Read |

The receiver:

1. drops bytes until it sees an `FF` that is followed by a byte that is not `FF`;
2. waits until L more bytes have arrived;
3. turns each `FF FF` pair in the payload back into a single `FF` (the payload gets one byte shorter per pair);
4. hands the payload to the message decoder.

A lone `FF` (not doubled) always means "a new frame starts here", and the library uses it to resync past a broken
frame. Read.

None of the messages the Knobster uses contain a `FF` byte, so in practice every frame is
`FF`, payload length, payload. Inferred from the values in sections 5 and 6.

## 4. Message ids the Knobster uses

The library's message engine knows ids `01` to `2A`. Only these matter for a Knobster:

| Id | Direction | Name (ours) | Payload | Payload length | Confidence |
|---|---|---|---|---|---|
| `01` | computer to knob | Hello | `01` | 1 | Seen on a real knob |
| `02` | knob to computer | Hello reply (device info) | `02 a ch b c d e slots [mode]` | 8 or 9, anything else is rejected; the real knob sent 9 | Seen on a real knob (layout); names of bytes 1, 3-6 Unknown |
| `16` | computer to knob | Reset (our name) | `16` | 1 | Seen on a real knob (sent; knob carried on fine); meaning Inferred |
| `03` | computer to knob | Pin set-up | `03 pin type x y` | 5 for the two types used here | Seen on a real knob |
| `04` | computer to knob | Device (dial) set-up | `04 dev kind count pins... [dialtype]` | 4 + count, + 1 for a dial | Seen on a real knob |
| `2A` | computer to knob | Set channel | `2A ch` | 2 | Read (not yet tried on a real knob) |
| `0B` | knob to computer | Dial step clockwise | `0B dev` | 2 | Seen on a real knob |
| `0C` | knob to computer | Dial step counter-clockwise | `0C dev` | 2 | Seen on a real knob |
| `0D` | knob to computer | Button pressed | `0D pin` | 2 | Seen on a real knob |
| `0E` | knob to computer | Button released | `0E pin` | 2 | Seen on a real knob |

Other ids in the engine (switches `07`/`08`, analog values, displays, a "message port" mode for ids `17`-`1E`) belong
to Sim Innovations' wider hardware family and are not used for a Knobster. Read (that they're unused is Inferred:
the Knobster set-up never creates those kinds).

### 4.1 Hello reply (`02`), byte by byte

| Payload byte | Field | What the library does with it | Confidence |
|---|---|---|---|
| 0 | `02` | Message id | Read |
| 1 | a | Decoded but not used by libknobster (perhaps a device type) | Read (unused); meaning Unknown |
| 2 | ch | **Channel**, `00`='A' to `0F`='P'. Becomes the value of `libknobster_get_channel` and fires the `CHANNEL` event | Read; the real knob sent `00` ('A') |
| 3 | b | Stored, not used further by the Knobster code | Read; meaning Unknown |
| 4, 5, 6 | c, d, e | Stored, not used (perhaps a firmware version) | Read; meaning Unknown |
| 7 | slots | Number of device (dial) slots in the knob. The repeating set-up clears every slot above the ones in use | Read (use); name Inferred; the real knob sent `02`, so no slot needs clearing |
| 8 (optional) | mode | Missing = 1. Modes 1 and 3 run the pin set-up cycle (section 6); mode 2 runs a different "message port" cycle that a Knobster doesn't need | Read; the real knob sent `03` |

**As seen on a real knob**, about 4 ms after the hello, in one IN packet:
`0b ff 09 02 07 00 07 05 05 00 02 03` followed by stale junk. Count `0b` (11 stream bytes); frame `FF`, length `09`,
payload `02 07 00 07 05 05 00 02 03`:

| Payload byte | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| Value | `02` | `07` | `00` | `07` | `05` | `05` | `00` | `02` | `03` |
| Meaning | id | unknown | channel 'A' | unknown | unknown | unknown | unknown | slots | mode |

Bytes 1 and 3-6 are not used by the maker's library and their meaning is unknown (bytes 3-6 might be a firmware
version, but nothing confirms that).

What "Knobster did not respond with correct internal message" means: the library waits for a frame whose payload is
an id-`02` message of length 8 or 9. Byte 1 is **not** checked. If none arrives within 3000 ms of sending Hello, the
library reports `ERROR_NO_RESPONSE` (and keeps that error until reconnect), then sends Hello again. Read.

## 5. Start-up sequence

| Step | Who | Frame on the stream | As one 16-byte OUT packet | Confidence |
|---|---|---|---|---|
| 1 | computer | `FF 01 01` (Hello) | `03 FF 01 01` + 12 x `00` | Seen on a real knob |
| 2 | knob | `FF 08 02 a ch b c d e slots` (or `FF 09 ... mode`) | the real knob: `0b ff 09 02 07 00 07 05 05 00 02 03` + junk, about 4 ms after the hello | Seen on a real knob |
| 3 | computer | `FF 01 16` (Reset), sent as soon as the reply is handled | `03 FF 01 16` + 12 x `00` | Seen on a real knob |
| 4 | computer | the full set-up (section 6), straight away | see section 6; on the real knob each line was its own OUT packet, about 20 ms apart | Seen on a real knob |

- The library sends Hello on its second poll after opening, i.e. after the first USB read and write both worked. Read.
- The library is "connected" (stops reporting `INITIALIZING`) as soon as the reply in step 2 arrives. Read.
- The library also sends `FF 01 16` when closing the knob, then keeps writing for up to 200 ms so it gets out. That is
  why we think `16` means "reset / forget the set-up". Read (bytes and timing); meaning Inferred.

## 6. The set-up messages and the repeating cycle

### 6.1 What the library configures

| Thing | Pins | Device id | libknobster event | Confidence |
|---|---|---|---|---|
| Minor dial | 1 and 0 (in that order) | `00` | `DIAL_MINOR_CW` / `DIAL_MINOR_CCW` | Read |
| Major dial | 2 and 3 | `01` | `DIAL_MAJOR_CW` / `DIAL_MAJOR_CCW` | Read |
| Push button | 4 | (not a device) | `BUTTON_PRESSED` / `BUTTON_RELEASED` | Read |

Device ids are handed out lowest-free-first, so the minor dial (set up first) is `00` and the major dial is `01`.
Read.

Which physical knob is which, **seen on a real knob**: device `00` ("minor") is the smaller **top** knob, the one that
pushes in as the button (pin 4); device `01` ("major") is the larger **bottom** knob. `0B` is clockwise and `0C`
counter-clockwise for both. (The library itself doesn't say; this matches the maker's manual.)

### 6.2 The frames

| Purpose | Frame | Fields | Confidence |
|---|---|---|---|
| Pin 1 is an encoder pin | `FF 05 03 01 04 01 02` | id `03`, pin `01`, type `04` (encoder pin), `01`, `02` | Seen on a real knob |
| Pin 0 is an encoder pin | `FF 05 03 00 04 01 02` | pin `00` | Seen on a real knob |
| Pin 2 is an encoder pin | `FF 05 03 02 04 01 02` | pin `02` | Seen on a real knob |
| Pin 3 is an encoder pin | `FF 05 03 03 04 01 02` | pin `03` | Seen on a real knob |
| Pin 4 is a button | `FF 05 03 04 05 01 32` | pin `04`, type `05` (button), `01`, `32` | Seen on a real knob |
| Device 0 = dial on pins 1, 0 | `FF 07 04 00 01 02 01 00 02` | id `04`, device `00`, kind `01` (dial), 2 pins, pins `01 00`, dial type `02` | Seen on a real knob |
| Device 1 = dial on pins 2, 3 | `FF 07 04 01 01 02 02 03 02` | device `01`, pins `02 03` | Seen on a real knob |
| Clear unused device slot N | `FF 04 04 0N 00 00` | kind `00` (none), 0 pins. Only for N = 2 up to slots - 1 | Read (the real knob reports 2 slots, so none is sent) |

Field meanings we are less sure of (Inferred): in a pin set-up, the `01` after the type looks like an "enabled" or
"input" flag; the last byte is the encoder's step type (`02`) for encoder pins, and `32` (50) for the button looks
like a 50 ms debounce. The dial type `02` is the same "encoder type 2" value. These values are fixed in the library.

### 6.3 Timing: why it repeats about every 0.9 s

| Rule | Confidence |
|---|---|
| Right after the reply, every pin and both devices are marked "to send", so the whole set-up goes out at once (about 53 stream bytes, 4 OUT packets) | Read |
| After that the library works through a cycle with one step per 100 ms: re-send each of the 5 pin set-ups, one per step (5 steps); re-send each dial set-up, one per step (about 2 steps); send a "clear" for each unused slot up to `slots`, one per step; then start again from the first pin | Read |
| So one full round takes about 0.7 s plus 0.1 s per unused slot. With a few spare slots that is about the 0.9 s seen on the bench | Inferred (the exact count of steps per round depends on the `slots` value from the reply) |
| Whether the knob needs the repeats | **Seen on a real knob: no, at least for several minutes.** After one set-up round and no repeats at all, the owner's knob kept reporting turns and presses for several minutes in Chrome on macOS. The maker's library repeats the round anyway. Whether the set-up survives the computer sleeping, or an unplug, is Unknown, so AvioWeave always redoes hello plus set-up on every connect and reconnect, and offers the repeats as an option (`keepAlive`, off by default) |

The 100 ms gap and the 3000 ms reply limit both use the computer's wall clock in milliseconds. Read.

## 7. Events from the knob

| Frame | Payload | Meaning | Library event | Confidence |
|---|---|---|---|---|
| `FF 02 0B 00` | `0B 00` | Minor dial (device 0, the top knob) one step clockwise | `DIAL_MINOR_CW` | Seen on a real knob |
| `FF 02 0C 00` | `0C 00` | Minor dial (top knob) one step counter-clockwise | `DIAL_MINOR_CCW` | Seen on a real knob |
| `FF 02 0B 01` | `0B 01` | Major dial (device 1, the bottom knob) one step clockwise | `DIAL_MAJOR_CW` | Seen on a real knob |
| `FF 02 0C 01` | `0C 01` | Major dial (bottom knob) one step counter-clockwise | `DIAL_MAJOR_CCW` | Seen on a real knob |
| `FF 02 0D 04` | `0D 04` | Button (pin 4, top knob pushed in) pressed | `BUTTON_PRESSED` | Seen on a real knob |
| `FF 02 0E 04` | `0E 04` | Button released | `BUTTON_RELEASED` | Seen on a real knob |

- `0B` means one step in the "+1" direction, which the library calls clockwise. `0C` is "-1". Read.
- The byte after `0B`/`0C` is the **device id** that was configured (not a pin). The byte after `0D`/`0E` is the
  **pin**. Read.
- One frame = one step or one button change; there are no counts or bit fields. Seen on a real knob: each detent sends its own frame (turning gave a run of repeated `0B 00` frames).
- Seen on a real knob (counted by the owner): both knobs click into 16 positions per full turn, so 16 turn frames = one full turn. Each knob has 12 ridges.
- On the real knob every event came as **one frame per IN packet**: `04 ff 02 0b 00` + stale junk. Several frames in
  one packet are allowed by the framing rules, so a receiver should still handle them (and frames split across
  packets). Seen on a real knob (one per packet); the rest Read.
- The library queues events and hands them out one per poll call. Read.

## 8. Channel

| Item | Fact | Confidence |
|---|---|---|
| Reading | The channel is payload byte 2 of the hello reply (`00`='A' .. `0F`='P'). Before the reply, get_channel returns -1 | Read |
| Setting | Frame `FF 02 2A ch`, sent once whenever the wanted channel differs from the current one (checked on every poll after start-up) | Read |
| Confirmation | None. As soon as the set-channel frame is queued, the library treats the new channel as current and fires `CHANNEL`. It does not wait for the knob | Read |
| Channel changed on the knob itself | Not handled by any separate message. Perhaps the knob sends a new hello reply | Unknown |

## 9. Connection states (libknobster's poll results)

Checked in this order on every poll. Read.

| Result | When |
|---|---|
| `NOT_CONNECTED` | The USB device isn't open |
| `ERROR_NO_RESPONSE` | No valid hello reply within 3000 ms (stays until reconnect) |
| `ERROR_TRANSFER` | A USB read or write failed (not a time-out) |
| `INITIALIZING` | Open, but no hello reply yet |
| `CHANNEL` | Once, right after the channel became known or changed |
| an event | The oldest queued dial or button event |
| `NO_EVENT` | Nothing queued |

## 10. Not determined

- What hello reply bytes 1 and 3-6 mean (`07` and `07 05 05 00` on the owner's knob).
- Whether one set-up round lasts longer than the several minutes seen, and whether it survives sleep or an unplug.
- Whether the knob ever sends anything unasked (for example after the channel is changed on the knob), and whether
  it ever packs several frames into one IN packet.
- Whether the set-channel message (`2A`) works on the real knob.
- The exact meaning of the fixed set-up bytes (`01`, `02`, `32`, dial type `02`).
- Whether older or DIY Knobsters speak the same protocol (this library only looks for `16d0:0e8a`, "Knobster V2").

## 11. Seen on a real knob

The owner's Knobster V2, Chrome on macOS, AvioWeave USB tester 0.1.5 (WebUSB):

1. `open()`, `selectConfiguration(1)`, `claimInterface(0)`, then a loop of `transferIn(3, 16)`.
2. Sent once, each as its own 16-byte zero-padded OUT packet on endpoint 4, about 20 ms apart:
   `03 FF 01 01` (hello), `03 FF 01 16`, `07 FF 05 03 01 04 01 02`, `07 FF 05 03 00 04 01 02`,
   `07 FF 05 03 02 04 01 02`, `07 FF 05 03 03 04 01 02`, `07 FF 05 03 04 05 01 32`,
   `09 FF 07 04 00 01 02 01 00 02`, `09 FF 07 04 01 01 02 02 03 02`.
3. The hello reply came about 4 ms after the hello, in one IN packet: `0b ff 09 02 07 00 07 05 05 00 02 03` and then
   junk (section 4.1).
4. With only that one set-up round (no repeats), events came at once and kept coming: first for 23+ seconds, then,
   in a longer try, still for several minutes. `04 ff 02 0b 00` / `0c 00` (top knob, clockwise / counter-clockwise),
   `0b 01` / `0c 01` (bottom knob), `0d 04` button pressed, `0e 04` released. One frame per IN packet, one frame per
   detent; the bytes after the count were stale junk.
5. Which knob is which was checked by hand: device `00` = the smaller top knob (the push button), device `01` = the
   larger bottom knob.

The device's serial number is deliberately not recorded anywhere.

## Sources

- Sim Innovations, **libknobster**, https://github.com/SimInnovations/libknobster : the x64 build
  `vs2026/libknobster/x64/libknobster.dll` (studied for the facts above, not run) and the header
  `vs2026/libknobster/libknobster.h` (event and state names, channel range). The repository README's License section
  says, verbatim: *"There is no license in place. You can use this software as you please."* We took that as the
  maker's permission to study the library. Only facts were taken: byte values, field order, sizes and time limits.
  Thank you, Sim Innovations.
- Sim Innovations, Knobster user manual, https://docs.siminnovations.com/knobster/user_manual/ : outer (big) and
  inner (small) knob roles, push button on the inner knob.
- AeroCommons, Knobster V2 Encoder Drives pyEfis on a Linux Bench,
  https://aerocommons.org/articles/2026-10-14-knobster-zero-events-linux-efis/ (CC BY-NC-SA 4.0, facts only): the
  knob needs a start-up sequence and a configuration message repeated about every 0.9 s. Their bytes match ours
  (hello `ff 01 01`, reply `02 07 00 07 05 05 00 02 03`, `ff 01 16`, the set-up ending `ff 07 04 01 01 02 02 03 02`
  for the bottom knob, and the same event frames). How it fits with our finding that no repeats were needed: their
  failed reader sent only hello and `16`, without the pin set-up lines, and got no events; ours sent the set-up
  lines once and the knob kept reporting. So the set-up must be sent at least once; on the owner's knob it did not
  have to repeat (see section 6.3). They did not test a single pass.
- The owner's own unit (USB tester: Describe, a silent claim-and-poll, then the start-up and set-up above):
  interface `ff/ff/ff`, endpoints `0x04` and `0x83`, 16 bytes, the hello reply, the events and the dial mapping
  (section 11).

Not used: libusb source (the DLL contains libusb, LGPL; none of it was copied or described), and no GPL project.
