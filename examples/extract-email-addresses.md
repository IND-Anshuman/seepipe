# Extract email addresses

Pull every email address out of a text, without repeats.

```sh
grep -oE '[[:alnum:]._+-]+@[[:alnum:].-]+' contacts.txt | tr 'A-Z' 'a-z' | sort -u
```

1. Prints only the parts that look like an email address, each on its own line.
2. Changes capital letters to small ones.
3. Sorts the addresses and drops repeated ones.

## contacts.txt

```text
Asha <asha@example.com>, Ben (ben.okafor@example.org)
Office: call 555 0100
For orders, write to Orders@Example.com or asha@example.com
Émile: emile+shop@example.net
```
