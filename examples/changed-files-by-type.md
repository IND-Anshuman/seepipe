# Count changed files by type

See which kinds of file changed, from the saved output of `git diff --name-only`.

```sh
sed 's/.*\.//' changed-files.txt | sort | uniq -c | sort -rn
```

1. Removes everything up to the last dot, so only the ending stays.
2. Puts equal endings next to each other.
3. Counts equal endings.
4. Puts the most common ending first.

## changed-files.txt

```text
README.md
docs/setup.md
package.json
src/app.ts
src/cart.ts
src/menu.test.ts
src/menu.ts
src/style.css
Dockerfile
tests/cart.test.ts
```

## Notes

A name without a dot, such as `Dockerfile`, stays as it is.
