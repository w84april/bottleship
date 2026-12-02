/**
 * Browser durability check for static deployments, including Vercel.
 * Uses the real VFS/OPFS overlay, then reloads the page and creates a fresh worker
 * before reading. An in-memory read immediately after writing cannot prove this.
 *
 * WGB=/apps/your-game.wgb BS_DEV_URL='http://localhost:5173/?game=dev' \
 *   bun tools/harness.ts run tools/harness/regression/browser-save-persistence.harness.ts
 * Point the harness at an isolated browser profile; only this run's unique file
 * is written and removed. The bundle's other saves are left intact.
 */
import assert from "node:assert/strict";
import { harness } from "../../harness";
import type { HarnessRunResult } from "../../../src/harness/types";

const wgb = process.env.WGB;
if (!wgb) throw new Error("Set WGB to the bundle URL to test");
const token = crypto.randomUUID();
const path = `C:\\Save\\bottleship-persistence-${token}.sav`;
const expected = `browser save persistence ${token}`;

function checked(result: HarnessRunResult): HarnessRunResult {
    assert.equal(result.ok, true, JSON.stringify(result.error));
    return result;
}

const capabilities = checked(await harness().evalPage(`({
    secure: window.isSecureContext,
    isolated: window.crossOriginIsolated,
    opfs: typeof navigator.storage?.getDirectory === "function"
})`).run()).named.evalPage;
assert.deepEqual(capabilities, { secure: true, isolated: true, opfs: true });

checked(await harness().openWgb(wgb).pause().call("fsWrite", path, expected).run());

// openWgb reloads the page first: the old worker and every in-memory file cache
// are gone. This read must reconstruct the save from committed browser storage.
const restored = checked(await harness().openWgb(wgb).pause()
    .call("fsRead", path, { encoding: "utf8" }).run()).named.fsRead as { content: string };
assert.equal(restored.content, expected, "save did not survive a page/worker restart");

checked(await harness().fsDelete(path).call("fsFlush").run());
console.log("PASS: isolated static build retained save bytes across a page/worker restart");
