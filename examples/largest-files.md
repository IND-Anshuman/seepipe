# Largest files from saved du output

Find what takes up the most space.

```sh
sort -rh sizes.txt | head -3
```

1. Sorts by size, largest first. The -h option understands K, M and G.
2. Keeps the three largest.

## sizes.txt

```text
4.0K	./notes
1.2M	./photos
900K	./music
3.1G	./videos
12K	./scripts
850M	./backups
```

## Notes

To make such a file on your own computer, run `du -sh * > sizes.txt`.
