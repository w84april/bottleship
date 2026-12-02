import type { VirtualInputDevice, PadState } from "./virtual-device";

/** Rebuild one source's keys together so shared targets remain down until all inputs release. */
export function publishKeyboardKeys(
    device: VirtualInputDevice, held: ReadonlyMap<string, number>, text?: ReadonlyMap<string, number>,
): void {
    device.releaseSource("hw-key");
    for (const [code, vk] of held) device.setKey(vk, true, "hw-key", text?.get(code));
}

export function publishGamepadKeys(
    device: VirtualInputDevice, pad: PadState, bindings: Readonly<Record<string, number>>, stickKeys: "off" | "arrows" | "wasd",
): void {
    device.releaseSource("mapped-pad");
    if (!pad.connected) return;
    for (const [button, vk] of Object.entries(bindings)) {
        if (pad.buttons & (1 << Number(button))) device.setKey(vk, true, "mapped-pad");
    }
    if (stickKeys !== "off") {
        if (pad.axes[0] < -16383) device.setKey(stickKeys === "wasd" ? 0x41 : 0x25, true, "mapped-pad");
        if (pad.axes[0] > 16383) device.setKey(stickKeys === "wasd" ? 0x44 : 0x27, true, "mapped-pad");
        if (pad.axes[1] < -16383) device.setKey(stickKeys === "wasd" ? 0x57 : 0x26, true, "mapped-pad");
        if (pad.axes[1] > 16383) device.setKey(stickKeys === "wasd" ? 0x53 : 0x28, true, "mapped-pad");
    }
}

/** THUG2's stock PC keys, sent through the same user-editable keyboard bridge. */
export const THUG2_GAMEPAD_KEYS: Readonly<Record<string, number>> = {
    0: 0x62, 1: 0x66, 2: 0x64, 3: 0x68,
    4: 0x67, 5: 0x69, 6: 0x61, 7: 0x63,
    8: 0x0d, 9: 0x1b, 10: 0x60, 11: 0x6e,
    12: 0x26, 13: 0x28, 14: 0x25, 15: 0x27,
};
