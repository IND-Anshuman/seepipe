# Sum a CSV column

Add up the numbers in one column of a table.

```sh
tail -n +2 orders.csv | cut -d, -f3 | awk '{ total += $1 } END { print total }'
```

1. Skips the first line, which holds the column names.
2. Keeps the third column.
3. Adds every number and prints the total at the end.

## orders.csv

```text
customer,item,total
Asha,notebook,120
Ben,pen,15
चित्रा,lamp,340
Asha,desk,2100
Ben,chair,899.5
Émile,pen,15
Asha,lamp,340
चित्रा,notebook,60
```

## Notes

This works for simple CSV files. It goes wrong if a value contains a comma.
