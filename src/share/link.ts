/** Everything a link holds. It is all after the #, which browsers never send to a server. */
export interface Shared {
  command: string;
  /** File name to content. The name "" is for text that is piped in. */
  texts: Record<string, string>;
  /** Numbers of the steps that are left out. */
  skipped: number[];
}
export type Read = { ok: true; shared: Shared } | { ok: false; message: string };

/** In bytes. A tiny link can unpack to gigabytes, so unpacking stops here. */
export const MAX_UNPACKED = 1_000_000;
/** In characters. Some chat and mail programs cut longer links. */
export const LONG_LINK = 8_000;
/** Three files, and text that is piped in. */
const MAX_TEXTS = 4;
const START = "#v1.";
const DAMAGED = "This link is damaged. Part of it may be missing. Ask for it again, or use your own pipeline here.";
const TOO_LARGE = "This link is too large to open. seepipe opens links with up to 1 MB of text.";

/** Returns "#v1." and the packed content. Links must keep working, so a new format needs a new number. */
export async function writeLink({ command, texts, skipped }: Shared): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify({ command, texts, skipped }));
  if (data.length > MAX_UNPACKED) throw new Error("This text is too large for a link. A link can hold up to 1 MB.");
  // "deflate" ends with a checksum, which "deflate-raw" does not have. So a link with a wrong character is noticed.
  const packed = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  let binary = "";
  for (const byte of packed) binary += String.fromCharCode(byte);
  return START + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Reads the part of an address after the page. Gives undefined if it is not a share link at all. */
export async function readLink(hash: string): Promise<Read | undefined> {
  if (!/^#v\d+\./.test(hash)) return undefined;
  if (!hash.startsWith(START)) return { ok: false, message: "This link was made with a newer version of seepipe. Reload the page to get it, then open the link again." };
  try {
    const packed = Uint8Array.from(atob(hash.slice(START.length).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const data = await unpack(packed);
    if (!data) return { ok: false, message: TOO_LARGE };
    const shared = check(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data)));
    if (shared) return { ok: true, shared };
  } catch {
    // Not base64, not packed text, a wrong checksum, or not JSON. It is the same to the person who opened it.
  }
  return { ok: false, message: DAMAGED };
}

/** Gives undefined, and stops at once, if there is more than the limit. */
async function unpack(packed: Uint8Array<ArrayBuffer>): Promise<Uint8Array | undefined> {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate")).getReader(), data = new Uint8Array(MAX_UNPACKED);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return data.subarray(0, length);
    if (length + value.length > MAX_UNPACKED) return void reader.cancel().catch(() => {});
    data.set(value, length);
    length += value.length;
  }
}

/** Anyone can write a link by hand, so nothing in it is trusted. */
function check(value: unknown): Shared | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { command, texts, skipped } = value as Record<string, unknown>;
  if (typeof command !== "string" || typeof texts !== "object" || texts === null || Array.isArray(texts) || !Array.isArray(skipped)) return undefined;
  const entries = Object.entries(texts);
  if (entries.length > MAX_TEXTS || !entries.every(([, text]) => typeof text === "string")) return undefined;
  if (!skipped.every((n) => Number.isInteger(n) && n >= 0)) return undefined;
  return { command, texts: Object.fromEntries(entries), skipped };
}
