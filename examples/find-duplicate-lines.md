# Find duplicate lines

List every line that appears more than once.

```sh
sort names.txt | uniq -d
```

1. Puts equal lines next to each other.
2. Keeps one copy of each line that has an equal neighbour.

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
