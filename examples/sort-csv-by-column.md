# Sort a CSV by one column

Put the most expensive orders first.

```sh
tail -n +2 orders.csv | sort -t, -k3,3nr
```

1. Skips the first line, which holds the column names.
2. Splits each line at the commas and sorts by the third column as numbers, largest first.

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

Without `n`, 15 would come after 120, because text is compared one letter at a time.
