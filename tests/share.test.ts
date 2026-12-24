import { describe, expect, test } from "vitest";
import { deflateSync } from "node:zlib";
import { MAX_UNPACKED, readLink, writeLink, type Shared } from "../src/share/link.ts";

const example: Shared = { command: "sort names.txt | grep 'a\\|é' | uniq -c", texts: { "names.txt": "Émile\nb\r\n\n😀 नमस्ते", "": "piped" }, skipped: [1] };
/** Packs anything the way a link is packed, to make links that seepipe itself would never write. */
const pack = (content: unknown) => "#v1." + deflateSync(typeof content === "string" ? content : JSON.stringify(content)).toString("base64url");
const problem = async (hash: string) => { const read = await readLink(hash); return read?.ok ? "opened" : read?.message; };

describe("share links", () => {
  test("bring back exactly what was shared", async () => {
    const link = await writeLink(example);
    expect(link).toMatch(/^#v1\.[\w-]+$/); // nothing that a chat program would cut or change
    expect(await readLink(link)).toEqual({ ok: true, shared: example });
  });

  test("links written today must open in every later version", async () => {
    expect(await readLink("#v1.eJwdyU0KgCAQBtCrDN_aOsBcJVv4t5BwtJwgMO8e9LZvINRSnEQwer2U3KqP0ku35JOWAANNj3bwwF9geCvOireCadCP3FqK4G2fH_QTGfo")).toEqual({ ok: true, shared: { command: "sort a.txt | uniq -c", texts: { "a.txt": "b\na\nb\n" }, skipped: [] } });
  });

  test("damaged links give a message", async () => {
    const link = await writeLink(example);
    for (const bad of ["#v1.", "#v1.%%%", "#v1.AAAA", link.slice(0, -5), link + "AAAA", link.slice(0, 5) + link.slice(9)]) expect(await problem(bad), bad).toMatch(/damaged/);
    // One wrong character, at every place.
    for (let i = 4; i < link.length - 1; i++) {
      const read = await readLink(link.slice(0, i) + (link[i] === "A" ? "B" : "A") + link.slice(i + 1));
      expect(read?.ok, `character ${i}`).toBe(false);
    }
  });

  test("a link from a newer version says so", async () => expect(await problem("#v2.abc")).toMatch(/newer version/));

  test("other addresses are not share links", async () => {
    for (const hash of ["", "#", "#top"]) expect(await readLink(hash)).toBeUndefined();
  });

  test("content of the wrong kind is refused", async () => {
    for (const bad of [null, 1, [], {}, "not JSON", { command: 1, texts: {}, skipped: [] }, { command: "ls", texts: { a: 1 }, skipped: [] }, { command: "ls", texts: [], skipped: [] }, { command: "ls", texts: {}, skipped: ["0"] }, { command: "ls", texts: {}, skipped: [-1] }, { command: "ls", texts: {} }])
      expect(await problem(pack(bad)), JSON.stringify(bad)).toMatch(/damaged/);
    expect(await problem(pack({ command: "ls", texts: { a: "", b: "", c: "", d: "", e: "" }, skipped: [] }))).toMatch(/damaged/);
    // Unknown fields are left out.
    expect(await readLink(pack({ command: "ls", texts: {}, skipped: [], more: "x" }))).toEqual({ ok: true, shared: { command: "ls", texts: {}, skipped: [] } });
  });

  test("a file can have any name", async () => {
    const texts = JSON.parse('{"__proto__":"a","constructor":"b"}') as Record<string, string>, read = await readLink(await writeLink({ command: "cat __proto__", texts, skipped: [] }));
    expect(read?.ok && Object.entries(read.shared.texts)).toEqual([["__proto__", "a"], ["constructor", "b"]]);
  });

  test("a small link that unpacks to a huge text is stopped early", { timeout: 30_000 }, async () => {
    const packed = deflateSync(Buffer.concat([Buffer.from('{"command":"ls","texts":{"a":"'), Buffer.alloc(100_000_000, "0"), Buffer.from('"},"skipped":[]}')]));
    expect(packed.length).toBeLessThan(200_000);
    // The end is damaged. Whoever unpacks everything finds that out, and whoever stops at the limit does not.
    packed[packed.length - 1]! ^= 1;
    expect(await problem("#v1." + packed.toString("base64url"))).toMatch(/too large/);
  });

  test("text over the limit cannot be shared, so no link is made that will not open", async () => {
    const big = (size: number): Shared => ({ command: "cat a", texts: { a: "x".repeat(size) }, skipped: [] });
    await expect(writeLink(big(MAX_UNPACKED))).rejects.toThrow(/too large/);
    expect(await problem(await writeLink(big(MAX_UNPACKED - 100)))).toBe("opened");
  });
});
