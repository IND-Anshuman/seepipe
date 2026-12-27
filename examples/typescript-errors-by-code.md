# Count TypeScript errors by code

Find the most common kinds of error in the saved output of `tsc`.

```sh
grep -oE "error TS[0-9]+" tsc-output.txt | sort | uniq -c | sort -rn | head -5
```

1. Prints only the error codes, one per line.
2. Puts equal codes next to each other.
3. Counts equal codes.
4. Puts the most common code first.
5. Keeps the first five.

## tsc-output.txt

```text
src/app.ts(12,5): error TS2322: Type 'string' is not assignable to type 'number'.
src/app.ts(31,9): error TS7006: Parameter 'event' implicitly has an 'any' type.
src/cart.ts(8,14): error TS2339: Property 'total' does not exist on type 'Cart'.
src/cart.ts(19,3): error TS2322: Type 'null' is not assignable to type 'Item'.
src/cart.ts(27,21): error TS2322: Type 'undefined' is not assignable to type 'string'.
src/menu.ts(4,10): error TS2305: Module './api' has no exported member 'load'.
src/menu.ts(16,7): error TS7006: Parameter 'item' implicitly has an 'any' type.
src/user.ts(22,18): error TS2339: Property 'email' does not exist on type 'Guest'.
src/user.ts(40,3): error TS2322: Type 'string' is not assignable to type 'Date'.

Found 9 errors in 4 files.
```

## Notes

AI assistants often write `npx tsc | grep ...`. To follow such a command here, run its first step yourself and paste the output.
