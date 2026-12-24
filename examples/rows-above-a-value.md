# Rows above a value

List the orders that cost more than 300.

```sh
awk -F, '$3 > 300' orders.csv | cut -d, -f1,3
```

1. Keeps the rows where the third column is more than 300.
2. Keeps the first and third columns.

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

The first line stays as well. Its third column is the word total, and awk compares words and numbers as text.
