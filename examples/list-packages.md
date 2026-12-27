# List the packages in package.json

Print each package that a JavaScript project needs, with its version.

```sh
jq -r '.dependencies + .devDependencies | to_entries[] | "\(.key) \(.value)"' package.json | grep -v "^@types/" | sort
```

1. Joins both lists of packages and prints a name and a version on each line.
2. Drops packages that only hold type information.
3. Puts the names in order.

## package.json

```json
{
  "name": "shop",
  "dependencies": {
    "preact": "^11.3.0",
    "zod": "^4.1.0"
  },
  "devDependencies": {
    "vite": "^8.4.5",
    "@types/node": "^24.19.5",
    "typescript": "^7.1.2",
    "prettier": "^3.6.0"
  }
}
```

## Notes

The `|` signs inside the quotes belong to jq. Only the two outside the quotes are pipes of the shell.
