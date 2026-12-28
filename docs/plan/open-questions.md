# Open questions

Move an answer into the right document, then delete the question.

## Scorer ideas being tried in the prototype

None of these are decided. They come from how current darts apps score.

1. Which way of entering a turn should come first: the total, dart by dart, or
   tapping a board? The prototype has all three for 501 and 301.
2. If people can enter darts one at a time, the turn also stores each dart. Is
   that worth the extra tapping? It would allow stats on doubles and triples.
3. Can anyone at the device fix an earlier turn in the current leg, or only undo
   the last one?
4. Which numbers belong beside the score: darts thrown, last turn, leg average,
   match average?
5. Is a heatmap of where darts land worth adding later? It needs dart by dart
   entry, and exact positions need board taps or a camera.

## Needed before standings

6. Are the tie-breakers and forfeit rules right? See [standings](standings.md).

## Needed before results emails

7. Is it one email after each match, or one summary after each night? Proposed:
   one summary, and any member can opt out.

## Needed before building

8. Postgres or SQLite? The rest of the stack is agreed. See
   [system design](system-design.md#parts).

## Can wait

9. Public or private repository, and which license
10. Which provider hosts the server, and which sends email
11. What to do about players under 18 on a public page

## Ask managers after they've used it

12. Is marking who's there workable as people come and go, or should players
   check in?
13. Which should be selected first for generated matches: casual or season?
