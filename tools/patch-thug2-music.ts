/** Offline fix for the original PC playlist's fixed startup shuffle.
 * Keep game modifications in the user's bundle, outside the emulator runtime.
 * Usage: bun tools/patch-thug2-music.ts original.exe shuffled.exe
 */
import { createHash } from "node:crypto";
import { readPeHeaders, rvaToFileOffset } from "@bottleship/formats/pe";

export function patchThug2Music(image: Uint8Array): Uint8Array {
    const digest = createHash("sha256").update(image).digest("hex");
    if (digest !== "52fc88849654b34839ec2f96bff3a8c0b7a855df9a207aab9f2fca2e6bd440f3") {
        throw new Error(`Unsupported THUG2 executable (${digest}); no bytes changed`);
    }
    const headers = readPeHeaders(image)!;
    const output = image.slice();
    const view = new DataView(output.buffer, output.byteOffset, output.byteLength);
    const cave = 0x644f00;
    const offset = (va: number) => {
        const off = rvaToFileOffset(headers, va - headers.imageBase);
        if (off === null) throw new Error(`Unmapped address 0x${va.toString(16)}`);
        return off;
    };
    // cdecl random(out_of): consume the original RNG value, then mix it with
    // Windows UTC time. Only the two playlist calls use this wrapper, so gameplay
    // keeps the original RNG sequence. EBP/EBX/ESI/EDI and stack cleanup are preserved.
    const code = Buffer.from(
        "5589e583ec08ff7508e80000000083c40450" +
        "8d45f850ff15c0516400583345f83345fc69c0b979379e31d2f7750889d0c9c3", "hex");
    code.writeInt32LE(0x403de0 - (cave + 14), 10);
    const caveOffset = offset(cave);
    if (output.subarray(caveOffset, caveOffset + code.length).some(byte => byte !== 0)) {
        throw new Error("Playlist wrapper's code padding is occupied");
    }
    output.set(code, caveOffset);
    for (const call of [0x4523a7, 0x4523b4]) {
        view.setInt32(offset(call) + 1, cave - (call + 5), true);
    }
    // Include the formerly unused .text padding in the section's virtual extent.
    const sectionTable = headers.peOff + 24 + view.getUint16(headers.peOff + 20, true);
    const textIndex = headers.sections.findIndex(section => section.name === ".text");
    view.setUint32(sectionTable + textIndex * 40 + 8,
        cave - headers.imageBase + code.length - headers.sections[textIndex].virtualAddress, true);
    return output;
}

if (import.meta.main) {
    const [input, output] = process.argv.slice(2);
    if (!input || !output || input === output) throw new Error("Usage: bun tools/patch-thug2-music.ts original.exe shuffled.exe");
    await Bun.write(output, patchThug2Music(new Uint8Array(await Bun.file(input).arrayBuffer())));
    console.log(`Wrote playlist shuffle fix to ${output}`);
}
