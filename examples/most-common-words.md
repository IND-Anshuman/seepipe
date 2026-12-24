# Most common words

Count how often each word appears in a text.

```sh
tr -cs 'A-Za-z' '\n' < book.txt | tr 'A-Z' 'a-z' | sort | uniq -c | sort -rn | head -5
```

1. Turns everything that is not a letter into a line break, so that each word is on its own line.
2. Changes capital letters to small ones, so that It and it count as the same word.
3. Puts equal words next to each other.
4. Merges equal words and counts them.
5. Puts the most common word first.
6. Keeps the first five.

## book.txt

```text
It was the best of times, it was the worst of times,
it was the age of wisdom, it was the age of foolishness,
it was the epoch of belief, it was the epoch of incredulity.
```

## Notes

This only knows the letters A to Z. Words with other letters are split into pieces.
