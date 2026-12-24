import { numbered, splitAt, type Describe } from "../src/view/describe.ts";

export default (({ has, value }) => {
  const verb = has("--complement") ? "removes" : "keeps", characters = value("-c", "-b");
  if (characters) return `${verb === "keeps" ? "Keeps" : "Removes"} ${numbered("character", characters)} of each line.`;
  return `${splitAt(value("-d") ?? "\t")} and ${verb} ${numbered("part", value("-f") ?? "1")}.`;
}) satisfies Describe;
