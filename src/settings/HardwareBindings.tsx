import React from "react";
import { DEFAULT_UI_SETTINGS, type UiSettings } from "../ui-settings";
import { describeBinding } from "../input/bindings";
import { THUG2_GAMEPAD_KEYS } from "../input/hardware-bindings";
import { Button, Hint, SectionHeading, SettingsRow } from "../ui";

const PAD_BUTTONS = [
  "Cross / A", "Circle / B", "Square / X", "Triangle / Y", "L1 / LB", "R1 / RB",
  "L2 / LT", "R2 / RT", "Share / Back", "Options / Start", "L3", "R3",
  "D-pad up", "D-pad down", "D-pad left", "D-pad right",
];
const keyLabel = (vk: number) => describeBinding({ t: "key", vk });
const GAME_KEYS = [
  0x20, 0x0d, 0x1b, 0x09, 0x08, 0x10, 0x11, 0x12,
  0x25, 0x26, 0x27, 0x28, 0x21, 0x22, 0x23, 0x24, 0x2d, 0x2e,
  ...Array.from({ length: 10 }, (_, i) => 0x60 + i), 0x6e,
  ...Array.from({ length: 26 }, (_, i) => 0x41 + i),
  ...Array.from({ length: 10 }, (_, i) => 0x30 + i),
  ...Array.from({ length: 12 }, (_, i) => 0x70 + i),
];

export default function HardwareBindings({ settings, onChange }: {
  settings: UiSettings;
  onChange: (patch: Partial<UiSettings>) => void;
}): React.ReactElement {
  const [capture, setCapture] = React.useState<string | null>(null);
  const [padButton, setPadButton] = React.useState("0");

  const captureKey = (id: string, label: string, accept: (e: React.KeyboardEvent) => void) => (
    <Button
      autoFocus={capture === id}
      aria-label={capture === id ? `${label}: press a key` : label}
      onClick={() => setCapture(id)}
      onKeyDown={(e) => {
        if (capture !== id) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || !e.keyCode || e.code === "F11") return;
        accept(e);
        setCapture(null);
      }}
    >{capture === id ? "Press a key…" : label}</Button>
  );
  const remove = (field: "keyboardBindings" | "gamepadKeyBindings", key: string) => {
    const next = { ...settings[field] };
    delete next[key];
    onChange({ [field]: next });
  };
  const gameKey = (label: string, vk: number, accept: (vk: number) => void) => (
    <select aria-label={label} value={vk} onChange={(e) => { setCapture(null); accept(Number(e.target.value)); }}>
      {vk === 0 && <option value={0} disabled>Choose game key…</option>}
      {vk !== 0 && !GAME_KEYS.includes(vk) && <option value={vk}>{keyLabel(vk)}</option>}
      {GAME_KEYS.map((key) => <option key={key} value={key}>{keyLabel(key)}</option>)}
    </select>
  );

  return <div data-host-input>
    <SectionHeading>Keyboard bindings</SectionHeading>
    <Hint>Add a key you press, then select the key the game expects from the list. Number-pad keys are available even without a number pad. Bindings are saved in this browser and apply to all games. F11 remains fullscreen.</Hint>
    {Object.entries(settings.keyboardBindings).map(([code, vk]) => <SettingsRow key={code} title={code.replace(/^Key/, "")}>
      {gameKey(`Game key for ${code}`, vk, (key) => onChange({ keyboardBindings: { ...settings.keyboardBindings, [code]: key } }))}
      <Button aria-label={`Remove ${code} binding`} onClick={() => remove("keyboardBindings", code)}>Remove</Button>
    </SettingsRow>)}
    {captureKey("add", "Add keyboard binding", (e) => onChange({ keyboardBindings: { ...settings.keyboardBindings, [e.code]: e.keyCode & 0xff } }))}

    <SectionHeading style={{ marginTop: 16 }}>Controller key bindings</SectionHeading>
    <Hint>Map controller buttons to the game&apos;s keyboard controls. Useful when the game has no controller setup. Unmapped buttons keep their normal controller input.</Hint>
    <Button onClick={() => { setCapture(null); onChange({ gamepadKeyBindings: { ...THUG2_GAMEPAD_KEYS }, gamepadStickKeys: "wasd" }); }}>Use THUG2 controller preset</Button>
    <Hint>Left stick steers; Cross jumps, Square flips, Circle grabs, Triangle grinds. In menus, use the D-pad and Share to confirm. Options pauses or goes back.</Hint>
    {Object.entries(settings.gamepadKeyBindings).map(([button, vk]) => <SettingsRow key={button} title={PAD_BUTTONS[Number(button)]}>
      {gameKey(`Game key for ${PAD_BUTTONS[Number(button)]}`, vk, (key) => onChange({ gamepadKeyBindings: { ...settings.gamepadKeyBindings, [button]: key } }))}
      <Button aria-label={`Remove ${PAD_BUTTONS[Number(button)]} binding`} onClick={() => remove("gamepadKeyBindings", button)}>Remove</Button>
    </SettingsRow>)}
    <SettingsRow title="Bind a controller button">
      <select aria-label="Controller button" value={padButton} onChange={(e) => { setPadButton(e.target.value); setCapture(null); }}>
        {PAD_BUTTONS.map((label, i) => <option key={i} value={i}>{label}</option>)}
      </select>
      {gameKey("New controller game key", 0, (key) => onChange({ gamepadKeyBindings: { ...settings.gamepadKeyBindings, [padButton]: key } }))}
    </SettingsRow>
    <SettingsRow title="Left stick keys">
      <select aria-label="Left stick keys" value={settings.gamepadStickKeys} onChange={(e) => onChange({ gamepadStickKeys: e.target.value as UiSettings["gamepadStickKeys"] })}>
        <option value="off">Controller input only</option>
        <option value="arrows">Arrow keys</option>
        <option value="wasd">W / A / S / D</option>
      </select>
    </SettingsRow>
    {capture && <Button onClick={() => setCapture(null)}>Cancel key capture</Button>}
    <Button onClick={() => { setCapture(null); onChange({
      keyboardBindings: { ...DEFAULT_UI_SETTINGS.keyboardBindings },
      gamepadKeyBindings: { ...DEFAULT_UI_SETTINGS.gamepadKeyBindings },
      gamepadStickKeys: DEFAULT_UI_SETTINGS.gamepadStickKeys,
    }); }}>Reset bindings</Button>
    <Button onClick={() => { setCapture(null); onChange({ keyboardBindings: {}, gamepadKeyBindings: {}, gamepadStickKeys: "off" }); }}>Clear bindings</Button>
  </div>;
}
