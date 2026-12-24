/** Small sample files with awkward content: blank lines, no final newline, accents, Windows endings. */
export const files: Record<string, string> = {
  "log": `10.0.0.1 - - [22/Dec/2026:10:00:00 +0000] "GET / HTTP/1.1" 200 812
8.8.8.8 - - [22/Dec/2026:10:01:00 +0000] "GET /about HTTP/1.1" 404 90
10.0.0.1 - - [22/Dec/2026:10:02:00 +0000] "GET /login HTTP/1.1" 200 4410
10.0.0.12 - - [22/Dec/2026:11:00:00 +0000] "GET / HTTP/1.1" 500 13
8.8.8.8 - - [22/Dec/2026:11:05:00 +0000] "GET / HTTP/1.1" 200 812
`,
  "app.log": `[2026-12-22 10:00:01] ERROR db timeout
[2026-12-22 10:00:02] INFO ok
[2026-12-22 10:00:03] Error: disk full
[2026-12-22 10:00:04] WARN slow
[2026-12-22 10:00:05] error db timeout
`,
  "orders.csv": "id,customer,total\n1,asha,120\n2,ben,15.5\n3,चित्रा,300\n4,asha,7\n5,Émile,15.5\n6,ben,99\n",
  "book.txt": "It was the best of times, it was the worst of times,\nit was the age of wisdom… it was the age of foolishness,\n\n\nit was the epoch of belief — it was नमस्ते 🙂 the epoch of incredulity.\n   \nThe end",
  "sizes": "4.0K\t./a\n1.2M\t./b\n900K\t./c\n3G\t./d\n12\t./e\n1.1M\t./f\n",
  "mail.txt": "Contact: a.b@example.com, bob@test.org;\nnone here\nx@y.co a.b@example.com\n",
  "data.json": '{"items":[{"n":"x","v":3},{"n":"y","v":10}],"ok":true}\n',
  "windows.txt": "b\r\na\r\nb\r\n",
  "fruit": "pear\napple\nPear\nfig\napple\napple\n\nfig\n",
  "left": "1 one\n2 two\n4 four\n",
  "right": "1 uno\n3 tres\n4 cuatro\n",
  "tabs": "a\tb\tc\nlonger\tx\ty\n",
  "months": "3 Mar v1.10\n1 Jan v1.9\n12 Dec v1.2\n",
};

/** Each option that people often use, at least once. Every step of every pipeline is compared. */
export const pipelines: string[] = String.raw`
cat log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -5
grep -i error app.log | sed 's/^\[[^]]*\] //' | sort | uniq -c | sort -rn
awk -F, '$3 > 100 {print $1}' orders.csv | sort -u | wc -l
tr -cs 'A-Za-z' '\n' < book.txt | tr 'A-Z' 'a-z' | sort | uniq -c | sort -rn | head
cat -n book.txt
cat -b book.txt
cat -s book.txt
cat -A windows.txt
cat -E tabs
cat -T tabs
cat fruit left
cat - left < right
tac fruit
nl book.txt
nl -ba fruit
rev mail.txt
head fruit
head -3 fruit
head -n 2 fruit
head -n -2 fruit
head -c 40 book.txt
tail fruit
tail -3 fruit
tail -n 2 fruit
tail -n +3 fruit
tail -c 5 fruit
cut -d, -f1,3 orders.csv
cut -d, -f2- orders.csv
cut -f2 tabs
cut -s -d, -f2 mail.txt
cut --complement -d, -f1 orders.csv
cut -d, -f1,3 --output-delimiter=: orders.csv
cut -c1-3 fruit
cut -c1-5 orders.csv
cut -b1-3 fruit
sort fruit
sort -r fruit
sort -u fruit
sort -f fruit
sort -n right
sort -rn right
sort -nr right
sort -h sizes
sort -rh sizes
sort -V months
sort -g orders.csv
sort -s -k1,1 log
sort -u -k1,1 log
sort -k2 sizes
sort -k2,2 -k1,1nr sizes
sort -t, -k2,2 -k3,3n orders.csv
sort -t, -k3,3nr orders.csv
sort -t , -k 3 -n orders.csv
sort -k2M months
sort -M mail.txt
sort -b fruit
sort -d mail.txt
sort -c fruit
sort -z fruit
sort book.txt
sort windows.txt | cat -A
LC_ALL=C sort orders.csv | head -2
uniq fruit
sort fruit | uniq
sort fruit | uniq -c
sort fruit | uniq -d
sort fruit | uniq -u
sort -f fruit | uniq -i
sort -f fruit | uniq -ci
sort fruit | uniq -D
uniq -f1 -c log
uniq -s 2 left
uniq -w 1 log
tr 'a-z' 'A-Z' < book.txt
tr '[:lower:]' '[:upper:]' < mail.txt
tr -d '\r' < windows.txt
tr -d '\n' < fruit
tr -s 'p' < fruit
tr -s ' ' '\n' < mail.txt
tr -dc '0-9\n' < log
tr ',' '\t' < orders.csv
grep apple fruit
grep -v apple fruit
grep -i PEAR fruit
grep -c 500 log
grep -n p fruit
grep -o '[0-9]*' left
grep -oE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+' mail.txt | sort -u
grep -w the book.txt
grep -x fig fruit
grep -E 'p{2}|fig' fruit
grep -F . sizes
grep -e pear -e fig fruit
grep -A1 -B1 none mail.txt
grep -C 1 INFO app.log
grep -m 1 apple fruit
grep -q apple fruit
grep -l a fruit left
grep -L apple fruit left
grep -h one left right
grep o left right
grep -H one left
grep -vE '^$' fruit
grep -vi pear fruit
grep nothing fruit
grep -oP '\w+(?=@)' mail.txt
grep -oP '\d+' left
grep --color=never here mail.txt
grep -v '^[[:space:]]*$' book.txt | cat -n
grep 'é\|É' orders.csv
sed 's/a/A/' fruit
sed 's/p/_/g' fruit
sed 's/P/_/gI' fruit
sed -n '2,3p' fruit
sed -n '/fig/p' fruit
sed '/^$/d' book.txt
sed '2d' fruit
sed '$d' fruit
sed -E 's/([a-z]+) ([a-z]+)/\2 \1/g' book.txt
sed 's/\bthe\b/THE/gI' book.txt
sed -e 's/a/1/' -e 's/e/2/' fruit
sed 'y/abc/xyz/' fruit
sed '1i\header' mail.txt
sed '$a\footer' mail.txt
sed 3q fruit
sed -n '$=' fruit
sed 's/.*/[&]/' fruit
sed 'N;s/\n/ /' left
awk '{print $1}' log
awk '{print $NF}' log
awk '{print NR": "$0}' fruit
awk 'NR==2' fruit
awk 'NR>1' orders.csv
awk 'length($0)>20' book.txt | nl
awk '!s[$0]++' fruit
awk -F, 'NR>1 {s+=$3} END {print s}' orders.csv
awk -F, 'NR>1 {a[$2]+=$3} END {for (k in a) print k, a[k]}' orders.csv | sort
awk -F'[][]' '{print $2}' app.log
awk -F: -v OFS=- '{print $1, $2}' app.log
awk '{printf "%-10s|%5.2f\n", $1, $10/3}' log
awk '{gsub(/[0-9]+/,"#"); print toupper(substr($0,1,30))}' log | uniq
awk 'BEGIN{print sqrt(16),int(3.7),length("abc"),substr("hello",2,3)}'
awk 'BEGIN{print sin(0),exp(0),log(1),2^10,1e6,0.1+0.2,100000*100000,2**10}'
awk 'BEGIN{printf "%05d %x %e %s\n",42,255,1234.5,"a"}'
awk '{n=split($0,p,","); print n, p[1]}' orders.csv
awk '/INFO/,/WARN/' app.log
awk '{sub(/a/,"b")} 1' fruit
awk '{print length($0), index($0,"e"), match($0,/p+/)}' orders.csv
awk '{$1=""; print}' left
wc fruit
wc -l fruit
wc -w book.txt
wc -c < book.txt
wc -m < book.txt
wc -L fruit
wc -l app.log mail.txt
paste left right
paste -d, left right
paste -sd, mail.txt
paste -s left
paste - - < fruit
join left right
join -a1 left right
join -v 1 left right
comm left right
comm -12 left right
comm -23 left right
diff left right
diff -u left left
seq 5
seq 2 5
seq 1 2 9
seq -w 8 11
seq -s, 3
seq 10 | awk '{s+=$1} END{print s/3}'
seq 3 | xargs
seq 3 | xargs -n1 echo n
seq 3 | xargs -I{} echo 'item {}'
seq 3 | tee /tmp/x
seq 5 | shuf -n 0
expand tabs
fold -w 20 mail.txt
column -t sizes
echo a b
echo -n a
echo -e 'a\tb'
printf '%s\n' a b
printf '%03d %.2f\n' 7 3.14159
basename /a/b.txt .txt
dirname /a/b.txt
base64 fruit
echo aGkK | base64 -d
md5sum fruit
sha256sum fruit
find . -name 'mail*' | sort
ls
jq . data.json
jq -r '.items[]|.n' data.json
jq -c '.items[]' data.json
jq '.items | map(.v) | add' data.json
jq -r '.items[] | [.n, .v] | @csv' data.json
jq -s length data.json
`.trim().split("\n");
