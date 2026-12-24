# Change upper to lower case

Write a list of names in small letters.

```sh
head -4 codes.txt | tr '[:upper:]' '[:lower:]'
```

1. Keeps the first four lines.
2. Changes every capital letter to a small one.

## codes.txt

```text
AB-1200
Ab-1300
cd-1400
CD-1500
EF-1600
```

## Notes

`tr` only changes the letters A to Z. Letters such as É stay as they are.
