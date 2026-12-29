# Open questions

Move an answer into the right document, then delete the question.

## Scorer ideas being tried in the prototype

None of these are decided. They come from how current darts apps score.

1. Which way of entering a turn should come first: the total, dart by dart, or
   tapping a board? All three felt good in the first real test, so all three stay.
2. If people can enter darts one at a time, the turn also stores each dart. Is
   that worth the extra tapping? It would allow stats on doubles and triples.
3. Can anyone at the device fix an earlier turn in the current leg, or only undo
   the last one?
4. Which numbers belong beside the score: darts thrown, last turn, leg average,
   match average?
5. Is a heatmap of where darts land worth adding later? It needs dart by dart
   entry, and exact positions need board taps or a camera.

## Scorer notes to revisit

- **Cricket numbers that are closed** look greyed out, as if they can't be
  tapped, but people still need to record a dart that hits one. They work today.
  They need to look closed and still look like something to tap.
- **Getting back to a match:** the link to undo the last result is useful, but
  shouldn't be the only way to a match's details. One idea is a menu with New
  match, Current match and History.

## Needed before standings

6. Are the tie-breakers and forfeit rules right? See [standings](standings.md).

## Needed before results emails

7. Is it one email after each match, or one summary after each night? Proposed:
   one summary, and any member can opt out.

## Needed before going live

8. Which service sends the sign-in emails? Until then, codes only show in the
   server's log.
9. Should people be able to sign up by themselves? For now, only someone a
   manager has added can sign in.

## Can wait

10. Which license, if the repository ever becomes public
11. Which provider hosts the server
12. What to do about players under 18 on a public page

## Ask managers after they've used it

13. Is marking who's there workable as people come and go, or should players
   check in?
14. Which should be selected first for generated matches: casual or season?
