import type { Describe } from "../src/view/describe.ts";

export default (({ has }) => {
  if (has("-d")) return "Keeps one copy of each line that is repeated right after itself.";
  if (has("-u")) return "Keeps only lines that are not repeated right after themselves.";
  return `Merges equal lines that are next to each other${has("-c") ? ", and counts them" : ""}.`;
}) satisfies Describe;
