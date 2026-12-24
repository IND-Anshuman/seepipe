S="/tmp/work"; mkdir -p "$S/readmes"; cd "$S/readmes"
for r in owner/one owner/two owner/three; do
 ( f=$(echo $r|tr / _); { gh api repos/$r --jq '"★\(.stargazers_count) created \(.created_at[:10]) pushed \(.pushed_at[:10]) lic \(.license.spdx_id) home \(.homepage)"'; timeout 25 gh api repos/$r/readme -H 'Accept: application/vnd.github.raw'; } > $f.md 2>&1 ) & done; wait
for f in *.md; do echo "##### $f"; head -c 1500 $f; echo; done
