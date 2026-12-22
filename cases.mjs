// Sample files and test pipelines for Phase 0. Throwaway code.
let r=7;const rnd=n=>(r=(r*1103515245+12345)%2147483648)%n;
const ips=['10.0.0.1','192.168.1.9','172.16.0.4','8.8.8.8','10.0.0.12','203.0.113.7','198.51.100.2'];
export const files={
'access.log':Array.from({length:120},(_,i)=>`${ips[rnd(rnd(7)+1)]} - - [22/Dec/2026:10:${String(i%60).padStart(2,'0')}:00 +0000] "GET /${['','about','api/items','login'][rnd(4)]} HTTP/1.1" ${[200,200,200,404,500][rnd(5)]} ${rnd(9000)}`).join('\n')+'\n',
'app.log':Array.from({length:60},(_,i)=>`[2026-12-22 10:00:${String(i).padStart(2,'0')}] ${['ERROR db timeout','INFO ok','Error: disk full','WARN slow','error db timeout'][rnd(5)]}`).join('\n')+'\n',
'orders.csv':'id,customer,total\n'+Array.from({length:50},(_,i)=>`${['asha','ben','चित्रा','dev','Émile'][rnd(5)]},${i},${rnd(300)}${rnd(2)?'.5':''}`).join('\n')+'\n',
'book.txt':"It was the best of times, it was the worst of times,\nit was the age of wisdom… it was the age of foolishness,\n\n\nit was the epoch of belief — it was नमस्ते 🙂 the epoch of incredulity.\n   \nThe end",
'du.txt':'4.0K\t./a\n1.2M\t./b\n900K\t./c\n3G\t./d\n12\t./e\n1.1M\t./f\n',
'mail.txt':'Contact: a.b@example.com, bob@test.org;\nnone here\nx@y.co a.b@example.com\n',
'a.json':'{"items":[{"n":"x","v":3},{"n":"y","v":10}]}\n',
'crlf.txt':'b\r\na\r\nb\r\n'};
const cases=[
["cat access.log","cut -d' ' -f1","sort","uniq -c","sort -rn","head -5"],
["grep -i error app.log","sed 's/^\\[[^]]*\\] //'","sort","uniq -c","sort -rn"],
["awk -F, '$3 > 100 {print $1}' orders.csv","sort -u","wc -l"],
["tr -cs 'A-Za-z' '\\n' < book.txt","tr 'A-Z' 'a-z'","sort","uniq -c","sort -rn","head"],
["awk '{print $9}' access.log","sort","uniq -c"],
["sort book.txt","uniq -d"],
["awk -F, 'NR>1 {s+=$3} END {print s}' orders.csv"],
["awk -F, 'NR>1 {a[$1]+=$3} END {for (k in a) print k, a[k]}' orders.csv","sort"],
["awk -F, 'NR>1 {a[$1]+=$3} END {for (k in a) print k, a[k]}' orders.csv"],
["sort -h du.txt","tail -3"],["sort -k2,2 -k1,1nr du.txt"],
["grep -oE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+' mail.txt","sort -u"],
["grep -oP '\\w+(?=@)' mail.txt"],
["wc -w book.txt"],["wc book.txt"],["wc -c < book.txt"],["wc -m < book.txt"],
["awk 'length($0)>20' book.txt","nl"],
["grep -v '^[[:space:]]*$' book.txt","cat -n"],
["sed '/^$/d' book.txt","tac"],["sed -E 's/([a-z]+) ([a-z]+)/\\2 \\1/g' book.txt"],
["sed -n '1,2p' book.txt","fold -w 20"],["sed 's/\\bthe\\b/THE/gI' book.txt"],
["cut -d, -f1,3 orders.csv","head -n -45"],["cut -c1-5 orders.csv","sort","uniq -c"],
["awk '{printf \"%-10s|%5.2f\\n\", $1, $10/3}' access.log","head -3"],
["awk '{gsub(/[0-9]+/,\"#\"); print toupper(substr($0,1,30))}' access.log","uniq"],
["paste -sd, mail.txt"],["seq 10","awk '{s+=$1} END{print s/3}'"],
["tr -d '\\r' < crlf.txt","sort","uniq -c"],["sort crlf.txt","cat -A"],
["seq 5","shuf -n 0"],["rev mail.txt"],["head -c 40 book.txt"],["tail -n +3 app.log","wc -l"],
["sort -t, -k3 -g orders.csv","tail -3"],["seq 3","xargs -n1 echo n"],["seq 3","tee /tmp/x"],
["jq -r '.items[]|.n' a.json"],["comm -12 du.txt du.txt"],["grep -c 500 access.log"],["awk 'BEGIN{print 1e6, 0.1+0.2, 100000*100000, 2**10}'"],
["column -t du.txt"],["LC_ALL=C sort orders.csv","head -2"]];

export const all=[...cases,...[["sort -k2 du.txt"],["sort -k2,2 -k1,1 du.txt"],["sort -k1,1nr du.txt"],["sort -t, -k1,1 -k3,3n orders.csv"],["sort -t, -k3,3nr orders.csv"],["sort -s -k1,1 access.log"],["sort -u -k1,1 access.log"],["uniq -d crlf.txt"],["uniq -f1 -c access.log"],["tr '[:lower:]' '[:upper:]' < mail.txt"],["cut --complement -d, -f1 orders.csv"],["cut -d, -f1,3 --output-delimiter=: orders.csv"],["grep -A1 -B1 none mail.txt"],["grep --color=never here mail.txt"],["sed '1i\\hdr' mail.txt"],["awk 'BEGIN{print sqrt(16),int(3.7),length(\"abc\"),substr(\"hello\",2,3)}'"],["awk 'BEGIN{print sin(0),exp(0),log(1),2^10}'"],["awk '!s[$0]++' app.log"],["awk -F'[][]' '{print $2}' app.log"],["awk 'BEGIN{printf \"%05d %x %e %s\\n\",42,255,1234.5,\"a\"}'"],["wc -l app.log mail.txt"],["sort -V du.txt"],["sort -M mail.txt"],["sort -z mail.txt"],["seq -w 8 11"],["yes | head -3"]]];
// The five pipelines from the brief. The first four are also all[0..3].
export const main=[...cases.slice(0,4),["yes","head -3"]].map(steps=>steps.join(' | '));
