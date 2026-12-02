# Development & self-hosting

## Prerequisites

- [Bun](https://bun.sh/) (the toolchain — install, dev server, tests, scripts).
- A browser with **WebGPU** (Chrome / Edge 113+) and **SharedArrayBuffer**. SAB requires the
  page to be cross-origin isolated (COOP/COEP headers); the dev server and
  `deploy/server.ts` set these for you. `localhost` is a secure context, so no TLS cert is
  needed for local development.

## Develop

```bash
bun install
bun run dev          # http://localhost:5174  (plain HTTP; localhost is a secure context)
```

Useful extras:

```bash
bun run dev:ssl      # opt into HTTPS (only needed to exercise the secure-context path)
bun run dev:logs     # log server on :3001 (start before streaming worker logs)
```

Open `?game=dev` for a bare emulator that exposes `window.loadApp('<url>')`, `window.worker`
and `window.dbg` — the entry point the automation harness drives (see
[`harness.md`](harness.md)).

## Build & self-host

```bash
bun run build                 # → dist/
bun run deploy/server.ts      # static server: COOP/COEP + HTTP Range (for WGB streaming)
```

The server must send `Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp` (SAB) and honor HTTP `Range` requests (so large
`.wgb` bundles stream instead of fully downloading). `deploy/server.ts` does both; any static
host works as long as it sets those headers and supports ranges. A reverse proxy in front must
preserve `Range`, `If-Range`, `ETag`, `Content-Range` and the 206 status. Streaming requires
a strong ETag; otherwise the loader stages a full local copy. Serve browser traffic
through a TLS reverse proxy with HTTP/2: the Bun server itself uses plain HTTP/1.1,
whose browser connection limit also constrains concurrent bundle requests. Range-aware
proxy caching is safe when its keys include the object version and byte range.

Optional env, all off by default:

| Variable | Effect |
| --- | --- |
| `BS_DIST_DIR` | serve a build from elsewhere (default `../dist`) |
| `BS_APPS_DIR` | serve `/apps/*.wgb` off a separate mount — the self-hosted equivalent of the R2 bucket behind `functions/apps/[[path]].ts`, so multi-GB bundles stay out of `dist` |
| `BS_AUTH_USER` + `BS_AUTH_PASS` | HTTP Basic auth over the whole site (private stands). `/healthz` stays open for container probes |

### Vercel and local saves

Import the repository in Vercel with the repository root as the Root Directory and
`main` as the production branch. The checked-in `vercel.json` configures the Vite
build, locked Bun install, `dist` output, and COOP/COEP response headers. Vercel
does not apply Cloudflare's `public/_headers` file. The public HTTPS v86 submodule
is fetched by Vercel's Git integration; its built JavaScript and the checked-in
WebAssembly assets do not need a Rust build on Vercel.

Game saves stay on the player's device in browser storage (OPFS),
keyed by the bundle's game ID. No server, database, or Vercel writable filesystem
is needed. Save in the game, then reopen the same bundle on the same browser
profile and site address. Use the project's stable production domain or a custom
domain: each preview/deployment hostname and `localhost` have separate storage.
A redeploy at the same production address keeps that address's saves. Clearing
site data removes them; private browsing does not retain them after the session.
**Settings → Library & Storage → Make persistent** requests protection against
automatic browser eviction; the browser decides whether to grant it.

To move existing localhost saves to Vercel:

1. Return to the library on localhost, then open **Settings → Library & Storage**
   and use **Download saves (.zip)** for the game.
2. Import and launch the same WGB on the production site once, then return to the
   library. This creates the matching game's storage container.
3. In **Settings → Library & Storage**, use **Import saves (.zip)** for that game,
   then relaunch it and use its Load Game/Continue action.

For THUG2, use a WGB whose manifest includes `emulator.createDirs: ["Save"]`;
see [THUG2 saving](thug2.md#saving). Preserve its game ID when repairing the bundle.
Game bundles are not included in the Git deployment: import your WGB through the
library, or configure separate bundle hosting with HTTP Range support. The
Cloudflare `APPS` R2 binding and Pages Functions do not run on Vercel.

Check a deployed page's response headers and browser capabilities:

```bash
curl -I https://your-production-domain/
# Cross-Origin-Opener-Policy: same-origin
# Cross-Origin-Embedder-Policy: require-corp
```

The browser should report `window.crossOriginIsolated === true` and expose
`navigator.storage.getDirectory()`. Verify persistence by saving, closing the
game tab, reopening the same production address, and loading the saved game.
The [browser save regression](../tools/harness/regression/browser-save-persistence.harness.ts)
automates a VFS save write and read across a fresh page and worker on any static
deployment; set `WGB` and `BS_DEV_URL` as described in the script.

### Containers

`deploy/docker-compose.yml` runs the stock `oven/bun` image over a bind-mounted payload —
`server.ts` needs no dependencies, so updating a deployment is an rsync, not an image rebuild.
`tools/make-stand.ts` assembles that payload from a build plus a JSON config naming the games:

```bash
bun run build
bun tools/make-stand.ts my-stand.json      # → <out>/{server.ts,docker-compose.yml,dist/,apps/}
```

The generated `dist/games-catalog.json` lists exactly the games in the config, and only their
box art ships — useful for a private stand that should not expose the public library.

A catalog entry can also set `"preload": true` (stand config: per game, or once for all of them):
the bundle is downloaded to OPFS before the game starts instead of being streamed on demand.
Streaming wins on a fast local origin — a big game boots after fetching only what the boot path
reads — but it costs one round trip per read, so a game that keeps pulling files at runtime
crawls over a high-latency link. Preloading trades a wait up front for local reads afterwards.
The `io` field supports more selective policies and profile preload; see
[runtime I/O policy](bundles.md#runtime-io-policy-and-access-profiles).

Cloudflare Pages uses `wrangler.jsonc` for the `APPS` R2 binding in preview and
production. Both use `bottleship-apps`; bundle delivery only reads this bucket.
The `X-WGB-Cache` response header identifies `HIT`, `MISS` or `BYPASS` on ranges.
Run `tools/harness/diagnostics/wgb-http-smoke.ts` with `WGB_URL` set to a deployed
bundle and `EXPECT_EDGE_CACHE=1` to check HEAD, pinned ranges, a real cache hit,
If-Range mismatch and unsatisfiable ranges without downloading the full archive.

## Quality gate

Run before sending a change — in this order:

```bash
bun tools/generate-index.ts          # 1. regenerate module barrel indexes
bun tools/validate-signatures.ts     # 2. WinAPI signature ⇆ implementation consistency
bun tools/validate-struct-offsets.ts # 3. struct layout offsets match the ABI
bun run typecheck                    # 4. TypeScript
bun test                             # unit + smoke tests
```

- **generate-index** — rebuilds the generated `index.ts` barrels for module directories.
  Custom hand-written indexes are detected and skipped.
- **validate-signatures** — cross-checks declared WinAPI function signatures against their
  implementations (parameter counts, calling conventions).
- **validate-struct-offsets** — verifies the field offsets of guest-visible structs against
  the documented Win32 / DirectX ABI.

## Repository layout

```
bottleship/
├── src/
│   ├── app/                     # React host UI
│   ├── harness/                 # main-thread half of the automation harness
│   └── worker/
│       ├── emulator.worker.ts   # Web Worker entry point
│       ├── core/                # CPU/scheduler, thunking, memory, HLE framework
│       ├── modules/             # WinAPI module implementations
│       ├── backends/webgpu/     # D3D/DDraw → WebGPU translation + post-FX
│       └── runtime/             # VFS, bundle loader, input, dialogs
├── packages/                    # standalone libraries (formats, repack)
├── tools/                       # build, bundling, harness, RE, quality-gate scripts
├── public/                      # static assets (fonts, covers, prebuilt wasm, bios)
├── deploy/                      # production static server
└── vendor/v86/                  # x86 emulator core (submodule)
```

## The v86 core

`vendor/v86/` is a fork of [v86](https://github.com/copy/v86), vendored as a submodule
(clone with `--recurse-submodules`). It is built to WebAssembly with
`vendor/v86/build-wasm.sh`; the generated Rust files are produced by that script and are not
checked in. From TypeScript, always access v86 properties with bracket notation
(`this["prop"]`) — the Closure Compiler advanced pass renames dot-notation properties.

### Section data foundation oracle

After changing guest-memory routing, PageTableManager, or v86 mapped/TLB/fast-memory
paths, run the actual CPU oracle against reviewed built engine artifacts:

```bash
bun run test:section-memory --lib-sha <reviewed-libv86-sha256> --wasm-sha <reviewed-wasm-sha256> --out <new-report-directory>
```

It requires Bun and both `vendor/v86/build/libv86.mjs` and `v86.wasm`;
`--lib` and `--wasm` can select another explicit build. Supply the SHA256 values
from that build's reviewed receipt. Missing artifacts, SHA mismatches, absent JIT
execution, and semantic mismatches fail; nothing is skipped. Interpreter and verified
JIT arms run sequentially and retain source/artifact pins, raw results, and generated
modules in a fresh directory.

This command is separate from `bun test` and the regular CI gate, which does not build
v86 artifacts. The pure data-route tests remain in the ordinary gate. The oracle
covers the opt-in data foundation, including CPU/HLE aliases and protection/lifetime
guards; it does not establish Win32 Section APIs, file I/O, atomics, or executable
mapping support.
