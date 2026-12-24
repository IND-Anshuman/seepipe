/** Gives characters that cannot be seen a sign, so that a blank or strange line is not a mystery. */
export function visible(line: string): string {
  if (line === "") return "(empty line)";
  if (/^ +$/.test(line)) return `(${line.length} space${line.length === 1 ? "" : "s"})`;
  // Unicode has a picture for each control character, at a fixed distance: 0x0d is ␍. Tabs stay tabs.
  return line.replace(/[\x00-\x08\x0a-\x1f]/g, (c) => String.fromCharCode(0x2400 + c.charCodeAt(0))).replace(/\x7f/g, "␡");
}
