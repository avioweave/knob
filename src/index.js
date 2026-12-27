// AvioWeave Knob: read a USB dual knob (two knobs stacked on the same center, the top one also a push button) from a web page.
// Plain ES modules, no build step. Input only: the library never sends anything to the device.
export const VERSION = '0.1.0';

export { Knobs, KNOB_CONTROLS, DEFAULT_KNOB_MAPPING, KNOB_USB_IDS, MOCK_KNOB_COLLECTIONS, createMockKnobs } from './knob.js';
export { Controllers, GAME_CONTROLLER_FILTERS } from './controllers.js';
export { Controller, describeEntry } from './controller.js';
export { inputLayout, layoutSummary, decodeInputReport, encodeInputReport, describeDevice, readBits, toHex, AXIS_NAMES } from './hid-layout.js';
export { controlEvents, checkEntry, axisSteps, findMovedAxis, newlyPressed } from './mapping.js';
export { gamepadFrame, frameKey, GAMEPAD_AXES } from './gamepad.js';
export { createMockDevices } from './mock.js';
export { describeUsbDevice } from './usb-info.js';
