# Replace text on matching lines

Change a word, but only on the lines you choose.

```sh
sed '/^server/s/http:/https:/' settings.txt | grep '^server'
```

1. On lines that start with server, changes http: to https:. Other lines pass through unchanged.
2. Keeps only the lines that start with server, to check the result.

## settings.txt

```text
name = shop
server.main = http://example.com
server.images = http://img.example.com
help = http://example.com/help
```
