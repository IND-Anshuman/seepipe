# Remove duplicates, keep the order

Keep the first copy of each line without sorting the file.

```sh
cat names.txt | awk '!seen[$0]++'
```

1. Reads the file.
2. Prints a line only if it has not been seen before.

## names.txt

```text
Asha Rao
Ben Okafor
Chitra Iyer
Asha Rao
Dev Patel
Émile Roux
Ben Okafor
Farah Khan
Asha Rao
```

## Notes

`seen[$0]++` counts how often the line has appeared. The count is 0 the first time, and `!` turns that into yes.
