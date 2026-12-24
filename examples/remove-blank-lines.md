# Remove blank lines

Drop empty lines, and lines that only contain spaces.

```sh
grep -v '^[[:space:]]*$' notes.txt | cat -n
```

1. Drops every line that has nothing but spaces from start to end.
2. Numbers the lines that are left.

## notes.txt

```text
Buy milk

Call the bank
   

Water the plants
```
