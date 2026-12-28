# Public API

Proposed. Read-only, no login, versioned from the start. It feeds the league's
public page, and any other site that wants to show stats and events.

| Endpoint | Returns |
| --- | --- |
| `GET /api/v1/seasons/{season}/standings` | Teams or players in ranking order |
| `GET /api/v1/seasons/{season}/players` | Averages, 180s and best checkouts |
| `GET /api/v1/seasons/{season}/results` | Finished matches and scores |
| `GET /api/v1/seasons/{season}/events` | Match nights, tournaments and news |

## Rules

- Players choose whether their full name is public.
- The API never returns email addresses.
- Responses are cached, so public traffic can't slow scoring.

A calendar feed for events comes in release 2.
