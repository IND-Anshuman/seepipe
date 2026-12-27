# Count TODO comments per file

Find the files with the most unfinished work, from saved search results.

```sh
grep -v "node_modules" todo-lines.txt | cut -d: -f1 | sort | uniq -c | sort -rn | head -10
```

1. Drops results from installed packages.
2. Keeps only the file name, which ends at the first colon.
3. Puts equal names next to each other.
4. Counts equal names.
5. Puts the file with the most results first.
6. Keeps the first ten.

## todo-lines.txt

```text
./src/app.ts:12:  // TODO: show an error message
./src/app.ts:48:  // TODO: remove this after the update
./src/cart.ts:7:// TODO: round the total
./node_modules/left/index.js:3:// TODO: write tests
./src/menu.ts:21:  // TODO: close with the Escape key
./src/cart.ts:33:  // TODO: support other currencies
./src/cart.ts:58:  // TODO: translate this text
./node_modules/right/index.js:90:// TODO: faster
./tests/cart.test.ts:5:// TODO: test an empty cart
```

## Notes

The sample is the output of `grep -rn "TODO" .`, which writes the file name, the line number and the line, with colons between them.
