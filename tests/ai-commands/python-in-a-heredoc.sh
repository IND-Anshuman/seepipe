cd /home/me/project; S=/tmp/work
python - <<'E'
p='src/ui/App.tsx'; s=open(p,encoding='utf8').read()
a='<div class="texts" ref={textBoxes}>'; assert s.count(a)==1
s=s.replace(a,'<div class="texts" ref={textBoxes} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) start(); }}>')
open(p,'w',encoding='utf8',newline='\n').write(s)
E
npx tsc && npx vite build | grep -c built; timeout 80 npx playwright test page --project=chromium --project=webkit -g "other controls" --repeat-each=2 2>&1 | sed 's/\x1b\[[0-9;]*m//g' > "$S/kb.log"; grep -vE "^\s*$" "$S/kb.log" | head -40
