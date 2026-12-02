import { expect, test } from "bun:test";
import { VirtualInputDevice } from "../../src/input/virtual-device";
import { publishKeyboardKeys, publishGamepadKeys, THUG2_GAMEPAD_KEYS } from "../../src/input/hardware-bindings";
import { INPUT_BUFFER_SIZE, KEY_BITFIELD_BASE, keyTextView } from "../../src/input/sab-layout";
import { DEFAULT_UI_SETTINGS, loadUiSettings } from "../../src/ui-settings";

test("republishing held remaps preserves the host keyboard's typed text", () => {
    const device = new VirtualInputDevice();
    const view = new Int32Array(new SharedArrayBuffer(INPUT_BUFFER_SIZE));
    device.attach(view, () => {});
    const held = new Map([["KeyA", 0x41]]);
    const text = new Map([["KeyA", "ф".charCodeAt(0)]]);
    publishKeyboardKeys(device, held, text);
    expect(keyTextView(view)[0x41]).toBe("ф".charCodeAt(0));
    held.set("ArrowDown", 0x62);
    publishKeyboardKeys(device, held, text);
    expect(keyTextView(view)[0x41]).toBe("ф".charCodeAt(0));
    expect(keyTextView(view)[0x62]).toBe(0);
    held.delete("ArrowDown");
    publishKeyboardKeys(device, held, text);
    expect(keyTextView(view)[0x41]).toBe("ф".charCodeAt(0));
});

test("new and older preferences use the saved defaults while explicit cleared bindings stay cleared", () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    let raw: string | null = null;
    try {
        Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
        Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => raw } });
        expect(loadUiSettings().keyboardBindings.ArrowDown).toBe(0x62);
        expect(loadUiSettings().gamepadKeyBindings[12]).toBe(0x57);
        raw = JSON.stringify({ masterVolume: 0.5 });
        expect(loadUiSettings().keyboardBindings).toEqual(DEFAULT_UI_SETTINGS.keyboardBindings);
        expect(loadUiSettings().gamepadStickKeys).toBe("wasd");
        raw = JSON.stringify({ keyboardBindings: {}, gamepadKeyBindings: {}, gamepadStickKeys: "off" });
        expect(loadUiSettings().keyboardBindings).toEqual({});
        expect(loadUiSettings().gamepadKeyBindings).toEqual({});
        expect(loadUiSettings().gamepadStickKeys).toBe("off");
    } finally {
        if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
        else Reflect.deleteProperty(globalThis, "window");
        if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
        else Reflect.deleteProperty(globalThis, "localStorage");
    }
});

test("saved hardware bindings reject malformed keys, button indices and virtual keys", () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    try {
        Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
        Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => JSON.stringify({
            keyboardBindings: { KeyJ: 32, "": 32, KeyK: 256, KeyL: "65", KeyM: 1.5 },
            gamepadKeyBindings: { 0: 98, 15: 39, 16: 13, "-1": 27 },
            gamepadStickKeys: "wasd",
        }) } });
        const settings = loadUiSettings();
        expect(settings.keyboardBindings).toEqual({ KeyJ: 32 });
        expect(settings.gamepadKeyBindings).toEqual({ 0: 98, 15: 39 });
        expect(settings.gamepadStickKeys).toBe("wasd");
    } finally {
        if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
        else Reflect.deleteProperty(globalThis, "window");
        if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
        else Reflect.deleteProperty(globalThis, "localStorage");
    }
});

test("mapped keys compose across buttons and devices and release on disconnect", () => {
    const device = new VirtualInputDevice();
    const view = new Int32Array(new SharedArrayBuffer(INPUT_BUFFER_SIZE));
    device.attach(view, () => {});
    const down = (vk: number) => !!(view[KEY_BITFIELD_BASE + (vk >> 5)] & (1 << (vk & 31)));
    const held = new Map([["KeyJ", 32], ["KeyK", 32]]);
    publishKeyboardKeys(device, held);
    device.commitNow();
    expect(down(32)).toBe(true);
    held.delete("KeyJ");
    publishKeyboardKeys(device, held);
    device.commitNow();
    expect(down(32)).toBe(true);
    publishGamepadKeys(device, { connected: true, buttons: 1, axes: [-32767, 0, 0, 0] }, { 0: 32 }, "arrows");
    held.clear();
    publishKeyboardKeys(device, held);
    device.commitNow();
    expect(down(32)).toBe(true);
    expect(down(0x25)).toBe(true);
    publishGamepadKeys(device, { connected: false, buttons: 1, axes: [-32767, 0, 0, 0] }, { 0: 32 }, "arrows");
    device.commitNow();
    expect(down(32)).toBe(false);
    expect(down(0x25)).toBe(false);
    publishGamepadKeys(device, { connected: true, buttons: 1, axes: [32767, -32767, 0, 0] }, THUG2_GAMEPAD_KEYS, "wasd");
    device.commitNow();
    expect(down(0x62)).toBe(true); // stock THUG2 jump
    expect(down(0x57)).toBe(true);
    expect(down(0x44)).toBe(true);
    expect(down(0x25)).toBe(false);
    publishGamepadKeys(device, { connected: true, buttons: (1 << 8) | (1 << 13), axes: [0, 0, 0, 0] }, THUG2_GAMEPAD_KEYS, "wasd");
    device.commitNow();
    expect(down(0x0d)).toBe(true); // menu confirm
    expect(down(0x28)).toBe(true); // menu navigation
    expect(down(0x62)).toBe(false);
    expect(down(0x57)).toBe(false);
});
