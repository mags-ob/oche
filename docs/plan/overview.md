# Overview

## The problem

A community of people who play darts together needs one place to score their
matches, keep standings and stats across seasons, and run tournaments, on a
server it controls. (Decided)

Matches are casual, for the season, or part of a tournament. Season matches are
semi-competitive and decide tournament placement. (Decided)

## Who it's for

Small to medium communities playing in any format: teams, individual singles,
rotating doubles, and playoffs or tournaments. (Decided)

The planning example is one community of 20 to 50 people on one server.

| Person | Needs to |
| --- | --- |
| Manager | Set up seasons and rules, pair people up, turn guests into players, fix mistakes |
| Tournament organizer | Create a bracket and keep it moving |
| Guest | Play casual and season matches with only a name |
| Player | Start a match, and see their stats overall or by match type |
| Captain (team nights, later) | Set the lineup and find subs |
| Scorer at the board | Enter each turn quickly, and undo mistakes |
| Public visitor | See standings, results, stats and events without an account |

## Objectives

Decided:

**Play comes first.** Starting a match matters more than managing data.
Anything that can be filled in later must not block a game.

1. Track scores, people, matches and stats, season by season.
2. Record every turn, not just final results.
3. Score on a signed-in phone or shared tablet at the board. The device creates
   the match.
4. Offer public APIs that can feed a public page with stats and events.
5. Be self-hostable, starting on a small cloud server and not on the home NAS.

Proposed:

6. Keep scoring when the venue's Wi-Fi drops.
7. Calculate every stat from recorded turns, so a correction fixes everything.
8. Let a community export all of its data.

## How it differs from a hosted service

DartConnect already covers most league needs. This project's reasons to exist
are owning the data, an open API, and no per-team fees.

## Out of scope for now (proposed)

- Video matches and a global online lobby
- Taking entry fees or other payments
- Automatic scoring from cameras or electronic boards
- Native app store apps
