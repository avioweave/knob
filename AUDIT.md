# Audit (2027-01-01)

## npm placeholder (`0.0.0-stage`)
`npm view @avioweave/knob versions` shows `0.0.0-stage, 0.2.1` — same
placeholder-publish artifact as the other repos in this batch. Confirmed
cosmetic only: `dist-tags.latest` on the real registry
(`https://registry.npmjs.org/@avioweave%2fknob`) is `0.2.1`, the real
content. `npm install @avioweave/knob` resolves correctly; the repo's own
README actually recommends installing via
`github:avioweave/knob#vX.Y.Z` anyway, so this is doubly moot. No action
needed.

## Git content: real, not a stub
Fresh `git clone` of `main` (HEAD `0b7864a`, tag `v0.2.1`) confirms a real,
working WebUSB/WebHID library for the Sim Innovations Knobster knob and
generic HID knob boxes: `src/knobster.js` (the reverse-engineered WebUSB
protocol — frame decoding, hello/set-up handshake, keep-alive, channel
set), `src/hid-layout.js`/`mapping.js`/`controller.js`/`controllers.js`
(generic HID descriptor decoding + editable mapping + Teach, shared with
the sibling `power-levers` repo), `docs/protocol.md` (protocol writeup
reconciled against a third-party article and confirmed on Lewis's real
hardware per the repo's own verified-on-hardware log). 1.4 MB repo, small
and focused as expected for a single-device controller library.

## Tests: real, passing
Fresh clone, `npm ci` + `npm test`:
```
tests 32
pass  32
fail  0
```
Covers HID descriptor decoding, generic mapping/Teach, the real Knobster
byte protocol (frame decode, handshake, keep-alive, reconnect), the
shared-origin device-permission model (so this demo doesn't grab other
AvioWeave demos' yokes/pedals/panels), and an explicit "input only" guard
that greps source for any output/feature-report call and fails if found
(matches the repo's input-only design rule).

## Live Pages demo: verified, no console errors
`https://avioweave.github.io/knob/` — Pages status `built`, HTTP 200.
Loaded with a persistent error/console hook (CDP
`Page.addScriptToEvaluateOnNewDocument`): zero errors on initial load. The
demo correctly shows instructional copy ("Plug the knob in, click Connect
knob...") since this device requires real WebUSB hardware present to
exercise further — no hardware was available in this sandboxed browser
session, so the "pretend knob" (`test/browser-knobster.mjs`'s mocked path)
is exercised by the existing test suite instead, which is the right
coverage split for a hardware-only interaction this audit can't physically
plug in.

## Bugs found
None. No fixes needed this pass.

## Items for Lewis's decision
- None beyond the harmless npm `0.0.0-stage` placeholder noted above.
