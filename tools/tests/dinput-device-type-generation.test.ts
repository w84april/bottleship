/**
 * DIDEVCAPS.dwDevType belongs to the generation that asked, not to the device.
 *
 * dinput8 reports the DI8DEVTYPE_* class bytes from dinput.h (DEVICE==MOUSE==0x11,
 * JOYSTICK==GAMEPAD==0x12, KEYBOARD==0x13); dinput<=7 reports DIDEVTYPE_* (1-5). They
 * are disjoint, and a DI8 engine routinely dispatches its buffered reads on the value —
 * The Bard's Tale computes `type - DI8DEVTYPE_JOYSTICK` and discards anything above 3, so
 * it keeps joystick/gamepad/keyboard (+driving/flight) and drops the 0x11 mouse class,
 * exactly as on real Windows. Given the legacy constant it read every device as
 * unclassifiable and dropped 100% of its input, while acquisition, the message queue,
 * the event counts and the frame loop all looked healthy. That is why this is pinned as
 * a contract rather than left to a comment.
 */
import { describe, expect, test } from "bun:test";
import { deviceTypeConstant } from "../../src/worker/modules/dinput/dinput";

const DI8 = true;
const LEGACY = false;

describe("DirectInput device-type constants follow the interface generation", () => {
    test("dinput8 answers the DI8DEVTYPE_* family", () => {
        expect(deviceTypeConstant("mouse", DI8)).toBe(0x11);   // DI8DEVTYPE_DEVICE == DI8DEVTYPE_MOUSE
        expect(deviceTypeConstant("keyboard", DI8)).toBe(0x13);
        expect(deviceTypeConstant("joystick", DI8)).toBe(0x12);
        expect(deviceTypeConstant("gamepad", DI8)).toBe(0x12);  // JOYSTICK and GAMEPAD share the class byte
        expect(deviceTypeConstant("unknown", DI8)).toBe(0x11);
    });

    test("dinput<=7 answers the legacy DIDEVTYPE_* family", () => {
        expect(deviceTypeConstant("mouse", LEGACY)).toBe(2);
        expect(deviceTypeConstant("keyboard", LEGACY)).toBe(3);
        expect(deviceTypeConstant("joystick", LEGACY)).toBe(4);
        expect(deviceTypeConstant("gamepad", LEGACY)).toBe(5);
        expect(deviceTypeConstant("unknown", LEGACY)).toBe(1);
    });

    test("the two families are disjoint — neither can be mistaken for the other", () => {
        const kinds = ["mouse", "keyboard", "joystick", "gamepad", "unknown"];
        const di8 = kinds.map((k) => deviceTypeConstant(k, DI8));
        const legacy = kinds.map((k) => deviceTypeConstant(k, LEGACY));
        for (const v of di8) expect(legacy).not.toContain(v);
    });

    test("the DI8 values survive the dispatch a DI8 engine actually performs", () => {
        // `movzx eax,cl; add eax,-0x12; cmp eax,3; ja <discard>` — the exe's own switch.
        // Joystick/gamepad (0x12), keyboard (0x13) and the driving/flight classes above
        // survive; the shared 0x11 mouse/device class is discarded — on real Windows too,
        // Bard's Tale reads its gameplay input from keyboard and gamepad only.
        for (const kind of ["keyboard", "joystick", "gamepad"]) {
            const idx = (deviceTypeConstant(kind, DI8) & 0xff) - 0x12;
            expect(idx).toBeGreaterThanOrEqual(0);
            expect(idx).toBeLessThanOrEqual(3);
        }
        const mouseIdx = ((deviceTypeConstant("mouse", DI8) & 0xff) - 0x12) >>> 0;
        expect(mouseIdx).toBeGreaterThan(3);
        // The legacy family is exactly what that dispatch throws away.
        for (const kind of ["mouse", "keyboard", "joystick", "gamepad"]) {
            const idx = ((deviceTypeConstant(kind, LEGACY) & 0xff) - 0x12) >>> 0;
            expect(idx).toBeGreaterThan(3);
        }
    });
});
