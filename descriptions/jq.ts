import { code, type Describe } from "../src/view/describe.ts";

export default (({ operands }) => (!operands[0] || operands[0] === "." ? "Reads JSON and prints it neatly." : `Reads JSON and picks out ${code(operands[0])}.`)) satisfies Describe;
