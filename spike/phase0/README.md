# Phase 0: proof that the idea works

Throwaway code. Nothing here is meant to be kept, except as tests for Phase 1.

## Results, 22 December 2026

| Done when | Result |
|---|---|
| Pipelines 1 to 4 match GNU at every step | **Yes,** 20 of 20 steps, byte for byte |
| Every other step matches, fails with a clear error, or is explained | **Yes.** 102 of 111 match, 6 give an error, 3 are explained in `differences.json` |
| `yes \| head -3` shows three lines, and `yes` alone does not freeze the page | **Yes.** Longest freeze in any pipeline: 69 ms |
| Following a line works on pipeline 1 | **Yes.** `15 10.0.0.12` leads back to exactly 15 log lines, all from that address |
| Three people can explain pipeline 1 | **Waiting for you.** See `testers.md` |
| Two of the three name a use for it | **Waiting for you** |

The reference is Debian 13.7 with GNU coreutils 9.7, grep 3.11, sed 4.9, gawk 5.2.1 and jq 1.7.

The 6 errors are missing tools (`tac`, `fold`, `shuf`, `rev`, `column`) and `grep -P`. `yes` is also missing
from psh; `engine.mjs` adds it.

Pipeline 3 cannot be followed past `sort -u` and `wc -l`. This is expected in Phase 0: `wc` has nothing to link,
and Phase 1 adds `sort -u`.

| Measured | Raw | gzip | Brotli |
|---|---:|---:|---:|
| `psh.wasm` | 5.59 MB | 1.94 MB | 1.40 MB |
| `psh-parser.wasm` | 0.41 MB | 0.16 MB | 0.13 MB |

In the browser, pipeline 1 showed all its output in about 0.4 s and all its links in about 1.2 s.

## Run it

```powershell
node serve.mjs
```

Then open http://localhost:4173.

```powershell
node --test links.test.mjs
```

```powershell
docker build -t seepipe-gnu .
```

```powershell
node compare.mjs
```

## Rebuild the engine

`engine/` is not in Git. It holds `psh.wasm`, `psh-parser.wasm`, `psh.mjs`, `NOTICE` and the two licences from
[psh](https://github.com/earendil-works/psh) at commit `234d9a999dd82bed91046b018feedb2a2016a123`.

On this PC the default Rust toolchain cannot build it, because Microsoft's linker is not installed. The GNU
toolchain, already installed, works. In the psh folder, from PowerShell and not Git Bash:

```powershell
cargo +stable-x86_64-pc-windows-gnu build --locked -p psh-wasm --target wasm32-unknown-unknown --profile wasm --target-dir target/shell
```

```powershell
cargo +stable-x86_64-pc-windows-gnu build --locked -p psh-wasm --no-default-features --target wasm32-unknown-unknown --profile wasm --target-dir target/parser
```

Each writes `wasm32-unknown-unknown/wasm/psh_wasm.wasm` inside its target folder. Copy the first to
`engine/psh.wasm` and the second to `engine/psh-parser.wasm`.

SHA-256 of the files used here:

```text
2a9771c6665c264d976247e5bd915b6cd9011918eb79cb3c65a4f510bf232ed2  psh.wasm
856ab497d03d9c8c1abaa11f07cafe94d4d403b9ffdcc2ab8692986adbc24553  psh-parser.wasm
a29a565052900846a65d8b5bef708e356326fd049a89bd2e226077b007bf4772  psh.mjs
```
