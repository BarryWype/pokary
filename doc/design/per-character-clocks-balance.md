# Per-character clocks: balance

Measured with `npm run pace` on the `clocks` branch.

## Setup

- Every tier 1 room and boss.
- Five trios of base classes, at levels 1, 3 and 5, in common tier 1 gear with
  a healing potion each.
- 20 seeds per room and trio.

## Columns

- **Won, lost, timed out:** the share of fights the party won, lost by dying,
  or lost by running out the 100 s clock.
- **Seconds:** the length of the fights won, at the 10th percentile, the median
  and the 90th percentile.
- **HP lost:** the party's average share of HP lost.
- **Busiest:** the median and 90th percentile of the busiest hero's share of the
  party's actions, as a multiple of a fair third. It is counted by gauge wraps,
  so multi-hit specials don't inflate it.

## Before: stage 6's balance with the review fixes, bossHpScale 1.25

| | Won | Lost | Timed out | Seconds p10 / p50 / p90 | HP lost | Busiest p50 / p90 |
|---|---|---|---|---|---|---|
| L1 room | 98% | 2% | 0% | 22 / 29 / 46 | 33% | ×1.13 / ×1.20 |
| L1 boss | 77% | 0% | **24%** | 43 / 58 / 93 | 16% | ×1.10 / ×1.18 |
| L3 room | 100% | 0% | 0% | 15 / 21 / 30 | 17% | ×1.15 / ×1.29 |
| L3 boss | 100% | 0% | 0% | 29 / 48 / 80 | 8% | ×1.13 / ×1.27 |
| L5 room | 100% | 0% | 0% | 11 / 16 / 23 | 8% | ×1.15 / ×1.33 |
| L5 boss | 100% | 0% | 0% | 21 / 36 / 58 | 4% | ×1.13 / ×1.25 |

Every level 1 timeout was against the Goblin Chief (60 HP × the Goblin Warren's
strength). Removing its roar changed nothing.

## After: bossHpScale 0.85 (the only change)

| | Won | Lost | Timed out | Seconds p10 / p50 / p90 | HP lost | Busiest p50 / p90 |
|---|---|---|---|---|---|---|
| L1 room | 98% | 2% | 0% | 22 / 29 / 46 | 33% | ×1.13 / ×1.20 |
| L1 boss | 100% | 0% | **0%** | 31 / 49 / 81 | 10% | ×1.10 / ×1.19 |
| L3 room | 100% | 0% | 0% | 15 / 21 / 30 | 17% | ×1.15 / ×1.29 |
| L3 boss | 100% | 0% | 0% | 21 / 34 / 55 | 5% | ×1.13 / ×1.26 |
| L5 room | 100% | 0% | 0% | 11 / 16 / 23 | 8% | ×1.15 / ×1.33 |
| L5 boss | 100% | 0% | 0% | 15 / 26 / 40 | 2% | ×1.13 / ×1.27 |

Tried along the way at level 1: bossHpScale 1.1 still timed out 14% of boss
fights, 1.0 timed out 5%, and 0.9 timed out 1%.

## Against the targets

| Target | Result |
|---|---|
| Room median 16–32 s | Met: 29 s at level 1, 21 s at level 3, 16 s at level 5 |
| Room 90th percentile | 46 s at level 1, above the 40 s the review suggested; left as stage 6 tuned it |
| Room HP lost about a third | Met at level 1 (33%); lower at higher levels, as expected |
| Boss median 40–60 s | Met at level 1 (49 s); 34 s at level 3 and 26 s at level 5, since levelled parties kill faster |
| Boss 90th percentile | 81 s at level 1, above the 75 s suggested |
| No boss losses to timeouts | Met at every level |
| Busiest hero at most 1.5× a fair share | Met: the highest 90th percentile is ×1.33 |

## Notes

- The hero clamp is 2.75–5.5 s, kept from stage 6. With one fast hero beside two
  of the slowest, it tops out at exactly 1.5× a fair share of actions.
- Bosses deal little damage at `bossDamageScale` 0.32: 10% of the party's HP at
  level 1. Boss fights are long rather than dangerous. Raising their damage is a
  design call left open.
