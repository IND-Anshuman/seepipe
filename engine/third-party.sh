#!/bin/sh
# Prints the licence of everything that Cargo and Rust put into psh.wasm. psh's own NOTICE covers copied code only.
# Runs inside the engine build, in the folder with psh's source.
set -eu
export LC_ALL=C
part() { printf '\n%s\n%s\n%s\n\n' "$LINE" "$1" "$LINE"; }
LINE=-------------------------------------------------------------------------------
target=wasm32-unknown-unknown rust=$(rustc --print sysroot)
echo "Packages that are compiled into psh.wasm, and their licences."
echo "Where a package offers a choice, seepipe uses it under the MIT licence."

cargo tree --locked -p psh-wasm --target $target -e normal --prefix none --no-dedupe -f '{p}|{l}|{r}' | sort -u | while IFS='|' read -r package licence url; do
  name=${package%% *} version=${package#* v}; version=${version%% *}
  case $package in
    psh-*) continue ;; # psh itself: LICENSE-MIT and NOTICE
    */psh/*) folder=${package##*\(}; folder=${folder%\)} ;;
    *) folder=$(echo "$CARGO_HOME"/registry/src/*/"$name-$version") ;;
  esac
  part "$name $version ($url), $licence"
  found=
  for file in LICENSE LICENSE.txt LICENSE-MIT COPYRIGHT LICENSE-WHATWG; do
    if [ -f "$folder/$file" ]; then found=yes; tr -d "\r" < "$folder/$file"; echo; fi # Git would change Windows line endings
  done
  if [ -z "$found" ]; then
    grep -q "^$name (\|^${name%-core} (" NOTICE || { echo "No licence text for $name $version" >&2; exit 1; }
    echo "Its licence is in psh's NOTICE."
  fi
done

part "The Rust Standard Library, MIT OR Apache-2.0"
echo "Copyright (c) The Rust Project Developers (see https://thanks.rust-lang.org)"
echo "Its Unicode tables: Copyright 1991-2024 Unicode, Inc., Unicode-3.0"
echo
cat "$rust/share/doc/rust/licenses/MIT.txt" "$rust/share/doc/rust/licenses/Unicode-3.0.txt"

# The packages that the standard library uses itself. Rust's own list also names its build tools, so take only
# those that come with this target.
for library in "$rust/lib/rustlib/$target/lib"/lib*.rlib; do
  name=$(basename "$library"); name=${name#lib}; name=${name%-*}
  awk -v name="$name" '
    /<h3>/ { title = $0; gsub(/<[^>]*>/, "", title); sub(/^[^a-z]*/, "", title); on = title; sub(/-[0-9].*$/, "", on); gsub(/-/, "_", on); on = on == name }
    on' "$rust/share/doc/rust/COPYRIGHT-library.html"
done | sed 's/<h3>[^a-z]*\(.*\)<\/h3>/\n'"$LINE"'\n\1, part of the Rust Standard Library\n'"$LINE"'/; s/<[^>]*>//g; s/&lt;/</g; s/&gt;/>/g; s/&#34;/"/g; s/&#39;/'"'"'/g; s/&#60;/</g; s/&#62;/>/g; s/&quot;/"/g; s/&amp;/\&/g; s/[[:space:]]*$//' | cat -s
