# Licence report

What is inside seepipe, what each licence asks for, and where seepipe does it. This is a careful reading of
the licences, not legal advice.

**Short answer:** everything in seepipe may be used, changed, sold and shared. The licences ask for credit, so
the finished page comes with one file, `licences.txt`, that holds all the texts below. Every page links to it.

| What | Licence | What it asks for | Where seepipe does it |
|---|---|---|---|
| seepipe itself | Apache-2.0 | Include the licence, keep `NOTICE`, say which files you changed | [`LICENSE`](../LICENSE), [`NOTICE`](../NOTICE) |
| [psh](https://github.com/earendil-works/psh), the shell | MIT or Apache-2.0, used as MIT | Include the copyright line and the licence | [`engine/psh/LICENSE-MIT`](../engine/psh/LICENSE-MIT) |
| Code that psh copied from 12 other projects, such as brush, GoAWK, jaq and jq | Mostly MIT. The full list is in the file | Include each copyright line and licence | [`engine/psh/NOTICE`](../engine/psh/NOTICE), written by psh's authors |
| 34 Rust packages compiled into psh | MIT, or a choice that includes MIT. Two are Apache-2.0 only (`deser-core`, `deser-json`), and `encoding_rs` also has a part under BSD-3-Clause | The same | [`engine/psh/THIRD-PARTY`](../engine/psh/THIRD-PARTY) |
| Rust's standard library | MIT or Apache-2.0, used as MIT. Its Unicode tables are under Unicode-3.0 | The same | [`engine/psh/THIRD-PARTY`](../engine/psh/THIRD-PARTY) |
| [Preact](https://github.com/preactjs/preact) | MIT | Include the copyright line and the licence | `licences.txt` |
| Atkinson Hyperlegible Next and Mono, the fonts | SIL Open Font License 1.1 | Include the licence. Do not sell the fonts on their own | `licences.txt` |

Vite, Vitest, Playwright, axe and TypeScript only build and test seepipe. No part of them is in the page.

## Things to know

- **psh's own notice is not complete for our use.** It credits the code that psh copied, but not the packages
  that Cargo compiles into it. That is why the engine build also writes `THIRD-PARTY`.
- Rust's list of notices also names packages for other systems and for testing. seepipe keeps those that come
  with the WebAssembly version of the library, which is more than the engine really contains. Four of these
  have no entry in Rust's list (`addr2line`, `adler2`, `miniz_oxide`, `object`). They print stack traces on
  other systems, and there is no trace of them in `psh.wasm`.
- GNU tools are used to test seepipe, in a separate container. No GNU code or text is in seepipe, so the GPL
  does not apply to it.

## How it stays up to date

- `npm run engine` writes `THIRD-PARTY` again, and stops if a package has no licence text.
- A test fails if the page uses a package from npm that is not credited.
