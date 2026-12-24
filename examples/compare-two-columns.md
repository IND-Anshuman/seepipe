# Compare two columns

Find products where the count does not match the records.

```sh
awk -F, 'NR > 1 && $2 != $3 { print $1 ": " $3 - $2 }' stock.csv | sort
```

1. Skips the first line, then prints the product and the difference where the second and third columns are not equal.
2. Puts the products in order.

## stock.csv

```text
product,expected,counted
pens,200,200
lamps,14,12
chairs,30,30
notebooks,85,91
desks,6,5
```
