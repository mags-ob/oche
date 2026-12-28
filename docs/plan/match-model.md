# Match model

The shared vocabulary. Proposed unless marked. Use these words in code,
screens and the API.

## People and seasons

- **Community:** the group running the league. One per install to begin with. (Decided for now)
- **Manager:** the person who owns or runs the community in the app.
- **Player:** a member, with an email address. Their history carries across
  seasons. (Decided)
- **Guest:** someone playing casual matches with only a name. They can become a
  player later and keep their history. (Decided)
- **Season:** a dated period with its own players, rules and points system.
- **Division:** an optional group within a season with its own standings.
- **Team** and **roster:** for team nights, a group of players and who is on it
  that season, including substitutes.
- **Device:** a signed-in phone or shared tablet. It creates and scores its own
  match. (Decided)

## Match types (decided)

| Type | Counts toward | Who can play whom |
| --- | --- | --- |
| Casual | Personal stats only | Anyone, including guests |
| Season | Stats and season standings | Any players, at any time |
| Tournament | Stats and the bracket | Only the pairing in the bracket |

Players can see their stats overall or for one match type. (Decided)

## A match, from largest to smallest

```
Match          one contest between two sides
  Leg          one game, such as 501 or cricket
    Turn       up to three darts by one player
```

- **Side:** one or more players on one half of a match. Singles is one player a
  side, doubles is two. A side may belong to a team, but doesn't have to.
- **Team night:** an optional group of matches between two teams. The matches
  inside it are ordinary matches.
- **Tournament:** a bracket or draw that creates matches and decides who plays.
- **Ending:** finished, forfeit or no contest. See [standings](standings.md).
- **Location:** optional on any match, for general stats by place later on. It's
  not a main feature. (Decided)

A turn records the player, order, score, darts used, and whether it was a bust.
Cricket turns also record the marks on each target. A leg records who threw
first. Closest to the bull decides that for the first leg. (Decided)

## Rules that must always hold

1. Turns are the source of truth. Standings and averages are calculated from
   them and can be rebuilt.
2. A correction keeps the old value, who changed it, and when.
3. Changing a season's rules never changes a finished season.
4. Only one device controls a match at a time.
5. A player can be in only one tournament match at a time. (Decided)
6. No contest matches count for nobody. (Decided)

## Scoring rules in the prototype

- 501 and 301, straight in and double out
- A turn that leaves 1 or goes below 0 is a bust and scores nothing
- Three-dart average is points scored, divided by darts thrown, times three
- Cricket uses 20 to 15 and bull, and needs all closed with equal or more points
