# Lines around an error

See what happened just before and after a crash.

```sh
grep -B 2 -A 1 CRASH app.log | cut -d' ' -f2-
```

1. Keeps the line with CRASH, the two lines before it and the one after it.
2. Removes the first word of each line, which is the date.

## app.log

```text
2026-12-22 09:14:02 server started
2026-12-22 09:15:40 user 118 signed in
2026-12-22 09:15:58 upload started: photo.png
2026-12-22 09:16:03 memory almost full
2026-12-22 09:16:04 CRASH out of memory
2026-12-22 09:16:10 server started
2026-12-22 09:17:22 user 204 signed in
```
