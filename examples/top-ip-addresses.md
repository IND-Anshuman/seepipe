# Top IP addresses in a log

Find which addresses send the most requests to a web server.

```sh
cat access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5
```

1. Reads the log.
2. Keeps only the first word of each line, which is the address.
3. Puts equal addresses next to each other.
4. Merges equal neighbours into one line and writes how many there were.
5. Puts the largest count first.
6. Keeps the first five lines.

## access.log

```text
192.0.2.44 - - [22/Dec/2026:09:00:00 +0000] "GET /login HTTP/1.1" 200 600
203.0.113.15 - - [22/Dec/2026:09:07:13 +0000] "GET /login HTTP/1.1" 301 4632
198.51.100.23 - - [22/Dec/2026:09:14:26 +0000] "GET /about HTTP/1.1" 200 5256
203.0.113.7 - - [22/Dec/2026:09:21:39 +0000] "GET /login HTTP/1.1" 500 6281
203.0.113.7 - - [22/Dec/2026:09:28:52 +0000] "GET / HTTP/1.1" 301 5708
198.51.100.23 - - [22/Dec/2026:09:35:05 +0000] "GET /api/orders HTTP/1.1" 404 4257
192.0.2.101 - - [22/Dec/2026:10:42:18 +0000] "GET /about HTTP/1.1" 200 7939
198.51.100.8 - - [22/Dec/2026:10:49:31 +0000] "GET /login HTTP/1.1" 200 9152
203.0.113.90 - - [22/Dec/2026:10:56:44 +0000] "GET /login HTTP/1.1" 200 4963
203.0.113.90 - - [22/Dec/2026:10:03:57 +0000] "GET /img/logo.png HTTP/1.1" 500 5287
198.51.100.23 - - [22/Dec/2026:10:10:10 +0000] "GET /img/logo.png HTTP/1.1" 200 6962
203.0.113.7 - - [22/Dec/2026:10:17:23 +0000] "GET /api/orders HTTP/1.1" 404 4901
203.0.113.7 - - [22/Dec/2026:11:24:36 +0000] "GET /api/orders HTTP/1.1" 200 2823
192.0.2.44 - - [22/Dec/2026:11:31:49 +0000] "GET /about HTTP/1.1" 200 4434
203.0.113.7 - - [22/Dec/2026:11:38:02 +0000] "GET / HTTP/1.1" 200 938
203.0.113.7 - - [22/Dec/2026:11:45:15 +0000] "GET /api/orders HTTP/1.1" 500 4774
192.0.2.44 - - [22/Dec/2026:11:52:28 +0000] "GET /img/logo.png HTTP/1.1" 404 7900
192.0.2.44 - - [22/Dec/2026:11:59:41 +0000] "GET /login HTTP/1.1" 200 3384
203.0.113.7 - - [22/Dec/2026:12:06:54 +0000] "GET / HTTP/1.1" 200 3500
198.51.100.23 - - [22/Dec/2026:12:13:07 +0000] "GET /api/orders HTTP/1.1" 200 3189
198.51.100.23 - - [22/Dec/2026:12:20:20 +0000] "GET /login HTTP/1.1" 200 5433
```

## Notes

`uniq` only merges lines that are next to each other. That is why `sort` has to come first.
