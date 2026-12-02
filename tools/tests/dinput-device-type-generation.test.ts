import { expect, test } from "bun:test";
import { deviceMatchesFilter, deviceTypeConstant } from "../../src/worker/modules/dinput/dinput";

// Microsoft SDK dinput.h: device types and EnumDevices classes are separate enums.
test("DirectInput device types match the SDK for each interface generation", () => {
    for (const [kind, legacy, di8] of [
        ["unknown", 1, 0x11], ["mouse", 2, 0x12], ["keyboard", 3, 0x13],
        ["joystick", 4, 0x14], ["gamepad", 5, 0x15],
    ] as const) {
        expect(deviceTypeConstant(kind, false)).toBe(legacy);
        expect(deviceTypeConstant(kind, true)).toBe(di8);
    }
});

test("DI8 class filters include game controllers without confusing them with the mouse", () => {
    for (const [kind, legacy] of [["mouse", 2], ["keyboard", 3], ["joystick", 4], ["gamepad", 5]] as const) {
        const type = deviceTypeConstant(kind, true);
        expect(deviceMatchesFilter(0, legacy, type, true)).toBe(true);
        expect(deviceMatchesFilter(1, legacy, type, true)).toBe(false);
        expect(deviceMatchesFilter(2, legacy, type, true)).toBe(kind === "mouse");
        expect(deviceMatchesFilter(3, legacy, type, true)).toBe(kind === "keyboard");
        expect(deviceMatchesFilter(4, legacy, type, true)).toBe(kind === "joystick" || kind === "gamepad");
        expect(deviceMatchesFilter(type, legacy, type, true)).toBe(true);
        expect(deviceMatchesFilter(legacy, legacy, type, false)).toBe(true);
        expect(deviceMatchesFilter(type, legacy, type, false)).toBe(false);
    }
});
