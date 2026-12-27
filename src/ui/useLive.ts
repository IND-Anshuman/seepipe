import { useEffect, useState } from "preact/hooks";
import type { LiveCommand, Message } from "../live/messages.ts";

/** The secret is in the address after #, which browsers keep to themselves. */
const key = location.hash.slice(1);
const ask = (path: string, method = "GET") => fetch(path, { method, headers: { authorization: `Bearer ${key}` } });

export const setSaving = (on: boolean) => ask(`/save/${on ? "on" : "off"}`, "POST").catch(() => undefined);

export interface News extends Omit<Message, "commands"> {
  /** The newest comes first. */
  commands: LiveCommand[];
}

/** What the agent does, as the server tells it. `lost` when the server is gone. */
export function useLive(): { news: News | undefined; lost: string | undefined } {
  const [news, setNews] = useState<News>(), [lost, setLost] = useState<string>();
  useEffect(() => {
    const commands = new Map<string, LiveCommand>();
    async function read() {
      const response = await ask("/events");
      if (response.status === 401) return setLost("This address is from an earlier start. Open the one that seepipe shows now.");
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
      for (let rest = ""; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
          const message = JSON.parse(line) as Message;
          for (const c of message.commands) c.text ? commands.set(c.id, c) : commands.delete(c.id);
          setNews({ ...message, commands: [...commands.values()].sort((a, b) => b.time - a.time) });
        }
      }
      setLost("seepipe was closed. Start it again to go on.");
    }
    read().catch(() => setLost("seepipe was closed. Start it again to go on."));
  }, []);
  return { news, lost };
}

/** The saved lines of a command, which grow while it runs. undefined until they have arrived. */
export function useLines(command: LiveCommand | undefined): ReadonlyMap<number, Uint8Array> | undefined {
  const [lines, setLines] = useState<{ id: string; copies: Map<number, Uint8Array> }>(), saved = command?.saved, id = command?.id;
  useEffect(() => {
    if (!id || !saved) return;
    let old = false;
    void (async () => {
      const before = lines?.id === id ? lines.copies : new Map<number, Uint8Array>(), copies = new Map<number, Uint8Array>();
      for (const [n, size] of Object.entries(saved)) {
        const known = before.get(Number(n));
        if (known?.length === size) copies.set(Number(n), known);
        else {
          const response = await ask(`/lines/${id}/${n}`).catch(() => undefined);
          if (old) return;
          if (response?.ok) copies.set(Number(n), new Uint8Array(await response.arrayBuffer()));
        }
      }
      if (!old) setLines({ id, copies });
    })();
    return () => void (old = true);
  }, [id, saved]);
  return saved && lines?.id === id ? lines?.copies : undefined;
}
