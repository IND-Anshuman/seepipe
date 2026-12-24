med() { docker exec my-container bash -c "cd /$1; export CI=1; timeout 40 npx playwright test budget --project=chromium --workers=1 -g 'six steps' 2>&1" | grep -oE 'with links: [0-9, ]+' | head -1 | grep -oE '[0-9]+' | sed -n 3p; }
o=""; n=""; for i in 1 2 3 4 5; do n="$n $(med new)"; o="$o $(med old)"; done; echo "new first. middle times, new:$n"; echo "                         old:$o"
docker rm -f my-container >/dev/null
S=/tmp/work; mkdir -p "$S/a" "$S/b"; tar xf "$S/ci3.tar" -C "$S/a"; tar xf "$S/ci5.tar" -C "$S/b"; diff -rq "$S/a" "$S/b"; rm -rf "$S/a" "$S/b"
