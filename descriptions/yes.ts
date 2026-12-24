import { code, type Describe } from "../src/view/describe.ts";

export default (({ operands }) => `Prints ${code(operands.join(" ") || "y")} again and again, without end.`) satisfies Describe;
