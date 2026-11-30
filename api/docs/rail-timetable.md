# Rail timetable (`/rail/*`)

`GET /rail/stations` and `GET /rail/timetable` answer "which trains go from
station A to station B" for a train timetable screen, without `/plan`. The
contract is in the README's [Rail timetable](../README.md#rail-timetable)
section; this file holds the facts and measurements behind the code's
constants. Code lives in `src/rail/timetable/` under `src/routes/rail.ts`.

## Why not `/plan?modes=2`

`/plan` caps results at 10, ranks by rider effort rather than by departure,
adds walking legs, has a 60/min rate limit, and any change on its path needs
the byte-identical real-feed differential run. A timetable wants every train
of a day, in departure order, station to station. So `/rail/timetable` is a
separate lookup over the same in-memory `TimetableIndex`; `/plan` is not
touched (only its service window check moved into the shared
`routes/serviceWindow.ts`, unchanged).

## Feed facts (feed of 2026-11-02)

- 2,155 rail trips (`route_type` 2) in 162 patterns, calling at 70 stops.
  Every rail stop is `location_type` 0 with no `parent_station`, and no bus
  calls at one, so a station is a stop id and a transfer happens at the same
  stop.
- `trip_headsign` is the train number (`tripNumbers` on the index); the
  rider-facing headsign is the trip's last station (`tripHeadsigns`), see
  `db/tripHeadsign.ts`.
- **No platform data** anywhere in the feed, so the contract has no
  platform field.
- Pickup and drop-off restrictions appear only at a trip's first and last
  stop (0 intermediate rail `stop_times` rows carry one), where they change nothing for a timetable, so the scan ignores them.
- The calendar has no `calendar_dates.txt` (see the root AGENTS.md); service
  is shown as `calendar.txt` states it.

## The scan

`scan.ts` is a backward profile scan by transfers left, over the rail trips
of the service days the request's window touches, plus the day before its
first date so 25:xx trips are found (three days in practice). Level 0 holds, per station, the
trains that reach the destination directly (the shared `pairVisits` walk,
also used by `/segments`). Level k holds, per station, each train boarded
there with the best level k-1 continuation from any later stop. Every
boarding at the origin, at every level up to `maxTransfers`, is a
candidate; `select.ts` then windows, Pareto filters and slices per request.

No hop rides through the origin or the destination: a journey calls at each
exactly once. Pareto alone does not catch "ride out to the next station,
come back through the origin and take the 00:25" when the 00:25 itself
departs after the window ends, because nothing inside the window then
beats the detour (seen on Tel Aviv Center to Carmel Beach, 23:53 via
HaShalom and 23:46 via Ben Gurion Airport). Passing the destination cannot
survive in any case (alighting there on the same train arrives earlier with
fewer changes), but it is excluded the same way.

A journey is also dropped when one of its own trains would do the whole
trip (`sameTrainWouldDo` in `scan.ts`):

- a later leg's train called at the origin at or after the journey left:
  23:39 Tel Aviv Center to Herzliya, wait, then the 00:25, which left Tel
  Aviv Center itself; a rider boards the 00:25 there;
- an earlier leg's train goes on to the destination, arriving no later than
  the journey does: stay on.

Each alternative leaves no earlier, arrives no later and has fewer changes,
so Pareto would drop the journey too, except when that train departs just
outside the window. The time conditions keep one real case: an express
that overtakes a local and meets it downstream. The local called at the
origin before the rider left, so "leave 5 minutes later, same arrival" is
an honest option.

## Windows

| Parameter | Window | Taken |
| --- | --- | --- |
| `date=YYYY-MM-DD` | departures from that date's local midnight to the next local midnight, in `TZ` | first `results` by departure |
| `departAfter=T` (or none: now) | departures in `[T, T+24h)` | first `results` by departure |
| `arriveBy=T` | arrivals in `(T-24h, T]` | last `results` by arrival, returned by departure |

`date` is the whole-day list. `departAfter=<date>T00:00<offset>` is not:
Israel's DST days are 23 hours (spring, a Friday) and 25 hours (autumn, a
Sunday) long, so a fixed 24 h either reaches into the next day or, on
2026-10-25, ends at 23:00 and drops the last hour's trains. The 422 service
window check uses the date asked about: `date` itself, `departAfter`'s date,
or `arriveBy`'s date.

Two transfers are always searched when `maxTransfers` is 2, not only when
fewer than `results` journeys were found: whether a journey is offered must
not depend on how many were asked for (the app's widget asks for 3 and its
day list for 150 for the same pair). It costs about 1 ms per pair at
`maxTransfers` 1 against about 8 ms at 2 (below).

Measured over all 4,830 ordered station pairs, whole day 2026-12-01
(`date=2026-12-01&results=150`), in process on an M-series laptop:

| | value |
| --- | --- |
| Pairs with no journey at `maxTransfers` 0 / 1 / 2 | 3,124 / 644 / 36 |
| Scan plus select, `maxTransfers` 2 | p50 7.6 ms, p99 25 ms |
| Network build (once per index) | 2 ms |
| Service-day masks (three days, rail trips only) | 7 ms |
| Journeys answered, by transfers 0 / 1 / 2 | 60,707 / 80,151 / 26,151 |
| Unwindowed scan result per pair (what the cache holds) | 306 journeys on average |

The 36 pairs left empty need three or more changes.

### `RAIL_TRANSFER_MIN_SECONDS = 180`

A change within one station, with no street walk; three minutes is
the `SAME_STATION_TRANSFER_SECONDS` default `/plan` already uses for a
platform to platform interchange. A tighter connection is not offered;
there is no headway scaling here because the app shows the change time and
warns below five minutes.

### `RAIL_TRANSFER_MAX_SECONDS = 3 h`

Without a cap, a scan spanning three days offers "change and wait overnight
for tomorrow's first train". Effect of the cap on the same 4,830 pairs
(measured before the no-revisit and same-train rules above, which only
remove journeys):

| Cap | Empty pairs | Journeys answered | Waits over 2 h |
| --- | --- | --- | --- |
| 1 h | 36 | 164,296 | 0 |
| 2 h | 36 | 165,655 | 50 |
| 3 h | 36 | 167,730 | 5,147 |
| 4 h | 36 | 168,648 | 4,902 |

No pair loses its last journey at any cap from 1 h; 3 h keeps the long
waits a sparse line (Dimona, for one) really needs, as every
journey shown is already Pareto-optimal: no later departure gets there as
early.

## Pareto and duplicates

A beats B when it leaves no earlier, arrives no later and changes no more
often, one of them strictly. A slower direct train therefore survives a
faster journey with a change. Applied after the request's window, so a
journey outside the window never removes one inside it (the whole-day list
would otherwise lose a 23:50 train to a faster 00:05 one). Journeys equal on
all three are one row to a rider; only the one with the longest shortest
change is kept.

## Cache

`cache.ts` keeps the unwindowed scan per (origin, destination, service
dates, `maxTransfers`) per index object, least recently used first out,
bounded by 512 pairs **and** 50,000 journeys. The journey bound is the one
that binds: 512 random pairs retained 272,443 journeys and 132 MB of heap
(486 B a journey, measured before the no-revisit and same-train rules,
which cut the average pair from 533 to 306 journeys), too much for the 4 GB production box. 50,000 journeys is
about 24 MB, roughly 160 average pairs (306 journeys each). A miss costs about 8 ms, so the
cache is for the hot pairs: the app's day list and widget for the same pair
on the same day share one entry.

Smoke timings against the real feed over HTTP (dev server, local):

| Query | Cold | Cached |
| --- | --- | --- |
| Tel Aviv Center to Carmel Beach, 08:00, results 10 | 93 ms (first request, includes building the network) | 4 ms |
| Same pair, `date=2026-11-30&results=150` | 35 ms | 4 to 6 ms (any `departAfter` on the same date shares the entry) |
| Be'er Sheva Center to Nahariya, 08:00 | 38 ms | |
| Dimona to Netanya, 05:00 (two changes) | 164 ms | |

## Realtime

Each leg carries a nullable `realtime` block (`realtime.ts`), filled like
`/stops/:id/departures` when the store has a fresh journey for the train.
Neither keyless source carries rail, so it is `null` today. A timetable can
list the same trip id on up to three service days while the store tracks
one running instance, so a leg more than 12 hours from now gets `null`.
