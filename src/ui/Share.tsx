import { useEffect, useRef, useState } from "preact/hooks";
import { LONG_LINK, writeLink, type Shared } from "../share/link.ts";

/**
 * Shows a link that holds the pipeline and its text. Nothing is made or copied until the person asks.
 * There is no content while the pipeline has a mistake.
 */
export function Share({ content }: { content: Shared | undefined }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<{ url: string } | { error: string }>();
  const [copied, setCopied] = useState("");
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCopied("");
    if (!content) setLink(undefined);
    if (!open || !content) return;
    let old = false;
    writeLink(content).then(
      (hash) => old || setLink({ url: location.href.split("#")[0] + hash }),
      (error: Error) => old || setLink({ error: error.message }),
    );
    // Packing takes a moment. The link for older content must not replace a newer one.
    return () => void (old = true);
  }, [open, content]);

  async function copy() {
    box.current!.select();
    try {
      await navigator.clipboard.writeText(box.current!.value);
      setCopied("Copied.");
    } catch {
      setCopied("Press Ctrl+C or ⌘C to copy the link."); // the browser refused, but the link is selected
    }
  }

  return (
    <details class="share" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Share</summary>
      <p><strong>Anyone with this link can read your sample data.</strong> The link itself holds the pipeline and its text. Nothing is uploaded.</p>
      {!content && <p>The link appears here when the pipeline is complete.</p>}
      {link && "error" in link && <p class="bad">{link.error}</p>}
      {link && "url" in link && (
        <>
          <p class="link">
            <input ref={box} aria-label="Link" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" onClick={copy}>Copy link</button>
          </p>
          {link.url.length > LONG_LINK && <p class="careful">This link has {link.url.length.toLocaleString("en")} characters. Some programs cut long links, so test it first, or use less text.</p>}
        </>
      )}
      <p aria-live="polite">{copied}</p>
    </details>
  );
}
