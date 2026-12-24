# Total per customer

Add up the orders of each customer.

```sh
tail -n +2 orders.csv | sort | awk -F, '$1 != name { if (name) print name, sum; name = $1; sum = 0 } { sum += $3 } END { print name, sum }'
```

1. Skips the first line, which holds the column names.
2. Puts the orders of the same customer next to each other.
3. Adds up the third column, and prints the total each time the customer changes.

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
