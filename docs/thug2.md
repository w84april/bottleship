# Tony Hawk's Underground 2

## Saving

The PC game expects an existing `Save` directory beside `THUG2.exe`. Installer
payload extraction can omit that empty directory; the game's Save Game action
then fails before it writes a file. Include it in the bundle's boot configuration:

```json
"emulator": {
  "createDirs": ["Save"]
}
```

For an existing WGB, preserve its other settings and game ID:

```bash
bun tools/wgb.ts patch-manifest thug2.wgb emulator.createDirs '["Save"]'
```

If `createDirs` already contains other paths, retain those too. Reload the game
from the repaired WGB. A copy previously imported into the library must be
imported again. Keep the same game ID so its existing persistent files remain
available. Save through **Pause → Game Options → Save Game**; browser storage
retains it.

## Keyboard and controller

Open **Settings → Input**. **Add keyboard binding** captures the physical key;
select the key the game expects from the list beside it, including number-pad
keys even if your keyboard has no number pad. For example, bind Space to Num2
for jump. Remove
a binding to restore that physical key's normal behavior. Settings persist in
this browser and currently apply to all games.

The built-in defaults retain the custom setup captured from Arc: arrow keys send
Num2/4/6/8, right Alt sends Num1, slash sends Num7, right Shift sends Num9,
semicolon sends Up, L sends Left, and quote retains its normal key. The controller
uses the actions below with both the D-pad and left stick sending W/A/S/D.
**Reset bindings** restores this setup; **Clear bindings** disables the keyboard
and controller remaps. Existing saved mappings take precedence over defaults.

For a DualShock 4 exposed through the browser's standard controller mapping,
choose **Use THUG2 controller preset**:

- Left stick: steer; Cross: jump; Square: flip; Circle: grab; Triangle: grind.
- L1/R1 and L2/R2: the game's default number-pad shoulder actions.
- D-pad: menus; Share: confirm; Options: pause/back.
- L3/R3: Num0/decimal.

The preset sends THUG2's default PC keys. It bypasses the native controller
configuration normally written by the Windows launcher. Buttons and stick keys
can be changed in the same panel. Click the game after closing Settings to return
focus to it.

## Music

Bink playback now pauses its audio consumer together with decoding. Once audio
starts, the playback cursor controls decoding; browser suspension cannot run the
decoder ahead and overflow its PCM queues. The clock is anchored after preroll so
it does not wait for samples beyond the buffered audio.

The original PC playlist uses a repeatable startup shuffle. PARTYMOD's reference
source identifies the two shuffle calls at `0x4523a7` and `0x4523b4`. The local WGB
has an offline executable patch that mixes Windows UTC time into those calls,
while still consuming each original RNG value. Gameplay's RNG sequence is retained.
No game-specific changes are made to the emulator. The patch tool accepts only
the SHA-256-pinned local executable and writes a separate output file:

```bash
bun tools/wgb.ts extract thug2.wgb rom/THUG2.exe /tmp/thug2-original.exe
bun tools/patch-thug2-music.ts /tmp/thug2-original.exe /tmp/thug2-shuffled.exe
bun tools/wgb.ts replace thug2.wgb rom/THUG2.exe /tmp/thug2-shuffled.exe
```

These steps are already applied to the local bundle; running them again on the
patched image is rejected. Re-import previously cached library copies and reload
the game to use the updated executable. A shuffled playlist can occasionally
choose the same first song by chance.

## Verified scope

The local PC bundle was checked in the main menu and training warehouse: floor,
ramps and character textures render using fixed-function vertices with ps_1_1
pixel shaders. An in-game `Custom Skater.SKA` save (90,112 bytes) matched the
committed browser storage and survived a full page/worker restart; Continue Story
resumed training. Controller
testing used a simulated standard pad through the browser polling path; physical
DualShock 4 testing and the full campaign remain outside this check.

Music checks covered different opening tracks on separate launches, uninterrupted
song progression across Settings visits, and five-second pauses through both the
browser audio engine and Bink's own pause API. Both retained position and resumed
at 15 decoded frames per second. Resetting bindings in the browser reproduced the
captured Arc keyboard and controller maps exactly.
