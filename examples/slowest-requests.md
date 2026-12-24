# Slowest requests

Find the pages that took the longest to load.

```sh
awk '{print $3, $2}' requests.log | sort -rn | head -3
```

1. Writes the time first and the page second.
2. Puts the largest time first.
3. Keeps the three slowest.

## requests.log

```text
GET /home 120
GET /search 2310
GET /login 95
POST /orders 1480
GET /search 1975
GET /about 60
GET /reports 4025
```

## Notes

The last number on each line of the log is the time in milliseconds.
