sed -i 's|^  \$("warning").textContent = "";|&\n  $("status").textContent = "Running…";|' page.mjs && grep -n -A1 '"warning").textContent = ""' page.mjs
