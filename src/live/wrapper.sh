#!/usr/bin/env bash
# seepipe adds `tee` between the steps of a pipeline, to save a copy of the lines. It does nothing else.
#
# Claude Code starts every shell command as: wrapper.sh '<command>'. A running seepipe says where the steps start.
# It can only send numbers, never a command. Without an answer, the command runs exactly as it came.
# To turn this off: npx seepipe --off

here="${BASH_SOURCE[0]%/*}" shell="$BASH" changed="" beat=0 port="" key="" wait=0.3
[[ $1 == *shell-snapshots/snapshot-zsh-* ]] && command -v zsh > /dev/null && shell="$(command -v zsh)"
[ "${BASH_VERSINFO[0]}" -lt 4 ] && wait=1 # the Bash of macOS has no parts of a second
# Saves at most 1 MB of a step. With stdbuf, lines are saved at once. On macOS they are saved when the step ends, also
# with stdbuf. In a loop, each round adds its lines, until seepipe says that the copy is full.
limit='head -c 1000000'
command -v stdbuf > /dev/null && limit='stdbuf -o0 head -c 1000000'
# Ubuntu 26.04 has a tee in Rust that makes the next pipe 16 times larger. A step could then finish that is normally
# stopped by `head`, with another exit code. GNU's tee is there too, under this name.
tee=tee
command -v gnutee > /dev/null && tee=gnutee
printf -v now '%(%s)T' -1 2> /dev/null || now="$(date +%s)"

# A running seepipe writes the time here every second. Asking a closed one would take 2 seconds on Windows.
[ -r "$here/running" ] && read -r beat port key < "$here/running"
# The Bash of macOS does not know |& and would show the added text in its error.
[[ ${BASH_VERSINFO[0]} -lt 4 && $shell == "$BASH" && $1 == *'|&'* ]] && beat=0
if [[ $beat =~ ^[0-9]+$ && $port =~ ^[0-9]+$ && $here =~ ^[A-Za-z0-9/._~\ -]+$ ]] && [ $((now - beat)) -le 3 ] && { exec 3<> "/dev/tcp/127.0.0.1/$port"; } 2> /dev/null; then
  changed="$(
    LC_ALL=C # positions are bytes
    printf '%s %s\n%s' "$key" "${#1}" "$1" >&3
    IFS= read -r -t "$wait" answer <&3 || exit
    [[ $answer =~ ^ok\ ([0-9]+)((\ [0-9]+)+)$ ]] || exit
    folder="$here/data/${BASH_REMATCH[1]}" out="" from=0 copy=0
    for at in ${BASH_REMATCH[2]}; do
      copy=$((copy + 1))
      out+="${1:from:at-from}command $tee >({ [ -e \"$folder/$copy.full\" ] || command $limit >> \"$folder/$copy\"; command cat; } > /dev/null 2>&1) | "
      from=$at
    done
    printf '%s' "$out${1:from}x" # the x keeps line breaks at the end
  )"
  exec 3>&-
fi
[ -n "$changed" ] && exec "$shell" -c "${changed%x}"
exec "$shell" -c "$1"
