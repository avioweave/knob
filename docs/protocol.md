# Knobster V2 USB protocol: fact sheet

Facts about how a computer talks to a Sim Innovations **Knobster V2** (USB `16d0:0e8a`), as read from Sim Innovations'
own Windows library, libknobster (x64 `libknobster.dll`, see Sources). This page lists facts only, in our own words
and tables. It contains no code from that library, no disassembly and nothing from libusb, which the DLL contains.

**Status: nothing here has been tried on a real knob yet.** Every row says how sure we are:

- **Read**: read directly from the maker's library (a byte value, a field position, a time limit).
- **Inferred**: our interpretation of what was read (a field's meaning or a name). It may be wrong.
- **Unknown**: the library doesn't say.

All numbers are hexadecimal unless written as milliseconds (ms) or as plain counts.

## 1. Layers at a glance

| Layer | What it is | Confidence |
|---|---|---|
| USB | Vendor-specific interface 0, bulk OUT `0x04`, bulk IN `0x83`, 16-byte transfers both ways | Read (the library's device table holds `16d0`, `0e8a`, `04`/16, `83`/16) |
| Packet | Each 16-byte transfer = 1 count byte + up to 15 bytes of a continuous byte stream | Read |
| Frame | The stream is cut into frames: `FF`, length, payload. Any `FF` inside the payload is sent twice | Read |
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
| OUT bytes after the count | Not meaningful. The maker's library leaves whatever was in memory there; we send `00` | Read (that they're ignored is Inferred) |
| When OUT is sent | Only when there are queued stream bytes; at most one OUT transfer per poll | Read |
| IN transfer (knob to computer) | 16-byte bulk read from `0x83` | Read |
| IN byte 0 | Number of stream bytes that follow | Read |
| IN bytes 1..count | Stream bytes, in order; bytes after the count are ignored | Read |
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
| `01` | computer to knob | Hello | `01` | 1 | Read |
| `02` | knob to computer | Hello reply (device info) | `02 a ch b c d e slots [mode]` | 8 or 9, anything else is rejected | Read (layout); names Inferred |
| `16` | computer to knob | Reset (our name) | `16` | 1 | Read (bytes); meaning Inferred |
| `03` | computer to knob | Pin set-up | `03 pin type x y` | 5 for the two types used here | Read |
| `04` | computer to knob | Device (dial) set-up | `04 dev kind count pins... [dialtype]` | 4 + count, + 1 for a dial | Read |
| `2A` | computer to knob | Set channel | `2A ch` | 2 | Read |
| `0B` | knob to computer | Dial step clockwise | `0B dev` | 2 | Read |
| `0C` | knob to computer | Dial step counter-clockwise | `0C dev` | 2 | Read |
| `0D` | knob to computer | Button pressed | `0D pin` | 2 | Read |
| `0E` | knob to computer | Button released | `0E pin` | 2 | Read |

Other ids in the engine (switches `07`/`08`, analog values, displays, a "message port" mode for ids `17`-`1E`) belong
to Sim Innovations' wider hardware family and are not used for a Knobster. Read (that they're unused is Inferred:
the Knobster set-up never creates those kinds).

### 4.1 Hello reply (`02`), byte by byte

| Payload byte | Field | What the library does with it | Confidence |
|---|---|---|---|
| 0 | `02` | Message id | Read |
| 1 | a | Decoded but not used by libknobster (perhaps a device type) | Read (unused); meaning Unknown |
| 2 | ch | **Channel**, `00`='A' to `0F`='P'. Becomes the value of `libknobster_get_channel` and fires the `CHANNEL` event | Read |
| 3 | b | Stored, not used further by the Knobster code | Read; meaning Unknown |
| 4, 5, 6 | c, d, e | Stored, not used (perhaps a firmware version) | Read; meaning Unknown |
| 7 | slots | Number of device (dial) slots in the knob. The repeating set-up clears every slot above the ones in use | Read (use); name Inferred |
| 8 (optional) | mode | Missing = 1. Modes 1 and 3 run the pin set-up cycle (section 6); mode 2 runs a different "message port" cycle that a Knobster doesn't need | Read |

What "Knobster did not respond with correct internal message" means: the library waits for a frame whose payload is
an id-`02` message of length 8 or 9. Byte 1 is **not** checked. If none arrives within 3000 ms of sending Hello, the
library reports `ERROR_NO_RESPONSE` (and keeps that error until reconnect), then sends Hello again. Read.

## 5. Start-up sequence

| Step | Who | Frame on the stream | As one 16-byte OUT packet | Confidence |
|---|---|---|---|---|
| 1 | computer | `FF 01 01` (Hello) | `03 FF 01 01` + 12 x `00` | Read |
| 2 | knob | `FF 08 02 a ch b c d e slots` (or `FF 09 ... mode`) | arrives in IN packets: count byte, then these bytes | Read (layout); actual values Unknown |
| 3 | computer | `FF 01 16` (Reset), sent as soon as the reply is handled | `03 FF 01 16` + 12 x `00` | Read |
| 4 | computer | the full set-up (section 6), straight away | see section 6 | Read |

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

Which physical knob is "minor" and which is "major" is **not** in the library. Sim Innovations' manual says the big
outer knob works the bottom (large-step) dial and the small inner knob works the top (small-step) dial, so our guess is
minor = the small top knob and major = the large knob under it. Inferred; needs a real test.

### 6.2 The frames

| Purpose | Frame | Fields | Confidence |
|---|---|---|---|
| Pin 1 is an encoder pin | `FF 05 03 01 04 01 02` | id `03`, pin `01`, type `04` (encoder pin), `01`, `02` | Read |
| Pin 0 is an encoder pin | `FF 05 03 00 04 01 02` | pin `00` | Read |
| Pin 2 is an encoder pin | `FF 05 03 02 04 01 02` | pin `02` | Read |
| Pin 3 is an encoder pin | `FF 05 03 03 04 01 02` | pin `03` | Read |
| Pin 4 is a button | `FF 05 03 04 05 01 32` | pin `04`, type `05` (button), `01`, `32` | Read |
| Device 0 = dial on pins 1, 0 | `FF 07 04 00 01 02 01 00 02` | id `04`, device `00`, kind `01` (dial), 2 pins, pins `01 00`, dial type `02` | Read |
| Device 1 = dial on pins 2, 3 | `FF 07 04 01 01 02 02 03 02` | device `01`, pins `02 03` | Read |
| Clear unused device slot N | `FF 04 04 0N 00 00` | kind `00` (none), 0 pins. Only for N = 2 up to slots - 1 | Read |

Field meanings we are less sure of (Inferred): in a pin set-up, the `01` after the type looks like an "enabled" or
"input" flag; the last byte is the encoder's step type (`02`) for encoder pins, and `32` (50) for the button looks
like a 50 ms debounce. The dial type `02` is the same "encoder type 2" value. These values are fixed in the library.

### 6.3 Timing: why it repeats about every 0.9 s

| Rule | Confidence |
|---|---|
| Right after the reply, every pin and both devices are marked "to send", so the whole set-up goes out at once (about 53 stream bytes, 4 OUT packets) | Read |
| After that the library works through a cycle with one step per 100 ms: re-send each of the 5 pin set-ups, one per step (5 steps); re-send each dial set-up, one per step (about 2 steps); send a "clear" for each unused slot up to `slots`, one per step; then start again from the first pin | Read |
| So one full round takes about 0.7 s plus 0.1 s per unused slot. With a few spare slots that is about the 0.9 s seen on the bench | Inferred (the exact count of steps per round depends on the `slots` value from the reply) |
| Whether the knob stops sending events if the repeats stop | Unknown. The library simply never stops repeating |

The 100 ms gap and the 3000 ms reply limit both use the computer's wall clock in milliseconds. Read.

## 7. Events from the knob

| Frame | Payload | Meaning | Library event | Confidence |
|---|---|---|---|---|
| `FF 02 0B 00` | `0B 00` | Minor dial (device 0) one step clockwise | `DIAL_MINOR_CW` | Read |
| `FF 02 0C 00` | `0C 00` | Minor dial one step counter-clockwise | `DIAL_MINOR_CCW` | Read |
| `FF 02 0B 01` | `0B 01` | Major dial (device 1) one step clockwise | `DIAL_MAJOR_CW` | Read |
| `FF 02 0C 01` | `0C 01` | Major dial one step counter-clockwise | `DIAL_MAJOR_CCW` | Read |
| `FF 02 0D 04` | `0D 04` | Button (pin 4) pressed | `BUTTON_PRESSED` | Read |
| `FF 02 0E 04` | `0E 04` | Button released | `BUTTON_RELEASED` | Read |

- `0B` means one step in the "+1" direction, which the library calls clockwise. `0C` is "-1". Read.
- The byte after `0B`/`0C` is the **device id** that was configured (not a pin). The byte after `0D`/`0E` is the
  **pin**. Read.
- One frame = one step or one button change; there are no counts or bit fields. Read.
- Several event frames can arrive in one IN packet, e.g. `08 FF 02 0B 00 FF 02 0B 00` + padding for two clockwise
  steps of the minor dial. Inferred from the framing rules (the knob's actual packing is Unknown).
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

- What the knob actually sends in the hello reply (byte 1, bytes 3-6, `slots`, and whether it is 8 or 9 bytes).
- Whether the knob needs the repeating set-up to keep reporting, or whether one round is enough.
- Which physical knob is "minor" (guess: small top knob) and which is "major".
- How the knob packs event frames into IN packets, and whether it ever sends anything unasked (for example after
  the channel is changed on the knob).
- The exact meaning of the fixed set-up bytes (`01`, `02`, `32`, dial type `02`).
- Whether older or DIY Knobsters speak the same protocol (this library only looks for `16d0:0e8a`, "Knobster V2").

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
  knob needs a start-up sequence and a configuration message repeated about every 0.9 s.
- The owner's own unit (USB tester, Describe and a silent claim-and-poll): interface `ff/ff/ff`, endpoints `0x04` and
  `0x83`, 16 bytes.

Not used: libusb source (the DLL contains libusb, LGPL; none of it was copied or described), and no GPL project.
