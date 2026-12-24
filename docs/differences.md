# Where seepipe differs from GNU

<!-- Made by `npm run docs` from src/data/differences.json. Do not edit this page by hand. -->

seepipe runs commands in your browser with [psh](https://github.com/earendil-works/psh), not with the GNU tools of a Linux computer.
Our tests run 298 steps in both and compare every byte. 286 are the same. This page lists all 12 that are not, with the reason.
The tests fail if a step differs and is not on this page, or if a step on this page no longer differs.

A command or option that the tests do not cover is marked "unchecked" in seepipe. It may still differ.

Compared with: sort (GNU coreutils) 9.7; grep (GNU grep) 3.11; sed (GNU sed) 4.9; GNU Awk 5.2.1, API 3.2, PMA Avon 8-g1, (GNU MPFR 4.2.2, GNU MP 6.3.0); jq-1.7; column from util-linux 2.41.5.

## Different output

### awk

awk does not promise an order for `for (k in a)`. seepipe prints the same lines, but GNU may print them in another order. Add `| sort` to get the same order everywhere.

    awk -F, 'NR>1 {a[$2]+=$3} END {for (k in a) print k, a[k]}' orders.csv

### cut

`cut -c` counts letters in seepipe. GNU counts bytes, so it can cut a letter such as é or च in half. English text gives the same result.

    cut -c1-5 orders.csv

### find

`find` lists files in the order the disk stores them, which is different on every computer. seepipe lists them by name. Add `| sort` to get the same order everywhere.

## Not available

### grep

`grep -P` works for simple patterns, but not for ones that look ahead or behind, such as `(?=…)`.

    grep -oP '\w+(?=@)' mail.txt

### tac

seepipe does not have `tac`, which prints lines in reverse order.

    tac fruit

### rev

seepipe does not have `rev`, which reverses the letters of each line.

    rev mail.txt

### join

seepipe does not have `join`, which combines two files by a shared column.

    join left right
    join -a1 left right
    join -v 1 left right

### shuf

seepipe does not have `shuf`, which mixes lines at random.

    shuf -n 0

### expand

seepipe does not have `expand`, which turns tabs into spaces.

    expand tabs

### fold

seepipe does not have `fold`, which breaks long lines.

    fold -w 20 mail.txt

### column

seepipe does not have `column`, which lines up columns.

    column -t sizes
