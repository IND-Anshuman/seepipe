# Tester script

For three people who are not involved in the project. About five minutes each, on a video call.

**Page:** https://ind-anshuman.github.io/seepipe/

**Pick, if you can:** one person who rarely uses the command line, one who uses it sometimes, one daily.

## Invite to send

> Could you help me test a small web page? It takes five minutes on a video call. You would share your screen
> and tell me what you see. You need a laptop with Chrome or Edge. There is nothing to install.

Do not send the link yet, and do not say what the page does.

## On the call

1. Ask them to share their screen. Then send the link.
2. Start timing when the page appears.
3. **Do not explain anything.** If they are stuck, say only: "What do you think it is doing?"

Ask these in order and write down their exact words:

1. "What does this command do, in your own words?" Stop timing when they get it right.
2. "What happened at the step called `uniq -c`?"
3. "Click any line in the last column. What is the page showing you?"
4. "Is there anything confusing?"
5. "When, if ever, would you use something like this?" Do not suggest uses.

**A correct answer to question 1:** it finds the five IP addresses that appear most often in the log, and how
many times each one appears.

"Looks cool" is not a use. "I would check my log commands with it" is.

| | Tester 1 | Tester 2 | Tester 3 |
|---|---|---|---|
| Uses the command line: never, sometimes, daily | | | |
| Explained pipeline 1 correctly | | | |
| Seconds until they did | | | |
| Named a use without help | | | |
| Confusing parts | | | |

**Pass:** all three explain pipeline 1, and at least two name a use without help.

## Afterwards

The public page is only for this test. To take it down, delete the `gh-pages` branch on GitHub.
