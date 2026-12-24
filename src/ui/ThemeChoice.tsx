import { useEffect, useState } from "preact/hooks";

/** public/theme.js reads this too, for the example pages. */
const KEY = "seepipe-theme";
/** Storage can be blocked, for example in a private window. The choice then lasts until the page is closed. */
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function ThemeChoice() {
  const [theme, setTheme] = useState(stored() ?? "auto");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch {}
  }, [theme]);
  return (
    <label class="theme">
      Theme{" "}
      <select value={theme} onChange={(e) => setTheme(e.currentTarget.value)}>
        <option value="auto">Same as device</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
