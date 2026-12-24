# Count errors by type

See which error happens most often in an application log.

```sh
grep ERROR app.log | sed 's/^\[[^]]*\] //' | sort | uniq -c | sort -rn
```

1. Keeps only the lines that contain ERROR.
2. Removes the date in square brackets, so that equal errors become equal lines.
3. Puts equal errors next to each other.
4. Merges equal neighbours and counts them.
5. Puts the most common error first.

## app.log

```text
[2026-12-22 09:14:02] INFO server started
[2026-12-22 09:14:40] ERROR database timeout
[2026-12-22 09:15:11] WARN slow query
[2026-12-22 09:16:03] ERROR disk full
[2026-12-22 09:16:09] ERROR database timeout
[2026-12-22 09:17:55] INFO user signed in
[2026-12-22 09:18:21] ERROR database timeout
[2026-12-22 09:19:30] ERROR payment refused
[2026-12-22 09:20:02] INFO user signed out
[2026-12-22 09:21:48] ERROR disk full
```
