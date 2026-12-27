# Show only the failing tests

Pick the failures, and the lines that explain them, out of a long test report.

```sh
grep -A2 "FAIL" test-output.txt | grep -vE "^--$|^$" | cut -c1-60 | head -20
```

1. Keeps lines with FAIL, and the two lines after each.
2. Drops blank lines, and the `--` that `grep -A` puts between groups.
3. Shortens each line to 60 characters.
4. Keeps the first 20 lines.

## test-output.txt

```text
PASS  tests/menu.test.ts (12 tests) 84ms
PASS  tests/user.test.ts (8 tests) 61ms
FAIL  tests/cart.test.ts > adds up the prices
Error: expected 30 but received 29.999999999999996, see the difference below
  at tests/cart.test.ts:14:22

PASS  tests/api.test.ts (21 tests) 340ms
FAIL  tests/date.test.ts > shows the date in the time zone of the reader
Error: expected '22 December' but received '21 December'
  at tests/date.test.ts:31:9

PASS  tests/links.test.ts (5 tests) 12ms

Tests  2 failed, 46 passed
```

## Notes

`head -20` can hide failures. When a report is long, count them first with `grep -c "FAIL"`.
