import { code, type Describe } from "../src/view/describe.ts";

export default (({ operands }) => (operands.length ? `Saves a copy in ${operands.map(code).join(" and ")} and passes every line on.` : "Passes every line on.")) satisfies Describe;
