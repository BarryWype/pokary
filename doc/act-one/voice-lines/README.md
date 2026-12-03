# Voice lines

One script per voice, one line per card, in card order. Record a script with
[speak.py](/Users/clovis/chatterbox-game/speak.py):

```bash
cd /Users/clovis/chatterbox-game
./venv/bin/python speak.py "/Users/clovis/server/pocket mercenaries/doc/act-one/voice-lines/odda.txt" --voice odda
```

`--voice odda` reads `reference/reference_odda.wav` (likewise `tamsin`, `marrow`; all three references exist).
The WAVs land in `chatterbox-game/audio/` as `line_NNN_<voice>_<timestamp>.wav`, NNN being the line number below.

Convert each WAV to the game's format (AAC, mono, 24 kHz, about 64 kbps, like `intro_1.m4a`):

```bash
ffmpeg -y -i audio/line_001_odda_<timestamp>.wav -ac 1 -ar 24000 -c:a aac -b:a 64k "/Users/clovis/server/pocket mercenaries/assets/audio/narration/odda_1.m4a"
```

File names use `_` where the card id has `-` (Android resource names allow only letters, digits and `_`).
Then give the card its clip in `src/content/story.ts`:
`voice: require('../../assets/audio/narration/odda_1.m4a') as AudioSource`. Until then a card with a
`voiceName` and no `voice` shows its text only.

## odda.txt (`--voice odda`)

| Line | Card | File |
|---|---|---|
| 1 | `odda-1` | `assets/audio/narration/odda_1.m4a` |
| 2 | `odda-2` | `assets/audio/narration/odda_2.m4a` |
| 3 | `odda-3` | `assets/audio/narration/odda_3.m4a` |
| 4 | `odda-4` | `assets/audio/narration/odda_4.m4a` |
| 5 | `kitchen-1` | `assets/audio/narration/kitchen_1.m4a` |
| 6 | `kitchen-2` | `assets/audio/narration/kitchen_2.m4a` |
| 7 | `tease-1` | `assets/audio/narration/tease_1.m4a` |
| 8 | `tease-2` | `assets/audio/narration/tease_2.m4a` |
| 9 | `tease-3` | `assets/audio/narration/tease_3.m4a` |
| 10 | `tease-4` | `assets/audio/narration/tease_4.m4a` |
| 11 | `tease-larder` | `assets/audio/narration/tease_larder.m4a` |
| 12 | `ravine-lockpick-1` | `assets/audio/narration/ravine_lockpick_1.m4a` |

Lines 7 to 11 are Odda's kitchen teases: `teaseCard()` finds the clip from the line (`teaseVoices`).
All 12 are recorded and wired.

## tamsin.txt (`--voice tamsin`)

| Line | Card | File |
|---|---|---|
| 1 | `tamsin-found-2` | `assets/audio/narration/tamsin_found_2.m4a` |
| 2 | `tamsin-1` | `assets/audio/narration/tamsin_1.m4a` |
| 3 | `tamsin-2` | `assets/audio/narration/tamsin_2.m4a` |
| 4 | `tamsin-hall-1` | `assets/audio/narration/tamsin_hall_1.m4a` |
| 5 | `tamsin-hall-2` | `assets/audio/narration/tamsin_hall_2.m4a` |
| 6 | `tamsin-hall-3` | `assets/audio/narration/tamsin_hall_3.m4a` |

`tamsin-cry` is gone (flow fixes: "cries" belong to the ravine and Marrow): drop its line and file. `tamsin-found-1`
(the captain) and `tamsin-found-2` now play at the start of a woods run with his room, `tamsin-1`/`2` on the rescue's
summary, and the hall cards on the first hall view after.
`tamsin-hall-3` says the workshop's price (60 gold, 10 timber): re-record it if `buildings.workshop.cost` changes.

## marrow.txt (`--voice marrow`)

| Line | Card | File |
|---|---|---|
| 1 | `marrow-1` | `assets/audio/narration/marrow_1.m4a` |
| 2 | `marrow-2` | `assets/audio/narration/marrow_2.m4a` |
| 3 | `marrow-3` | to record |

## To record (flow fixes, doc/design/act-one-flow-fixes-prompt.md)

Text-only for now (a `voiceName` with no `voice` clip):

| Voice | Card | Line |
|---|---|---|
| captain | `woods-deeper-1` | "The trail runs on past where we turned back last time. We could go further. Bring meat for a fire." |
| captain | `one-eye-1` | "Those tracks. Something big hunts these woods." |
| tamsin | `tamsin-stone-1` | "Done, and not a splinter out of place. Next I'll want stone for the inn, and there's none on this side of the ravine. Folk say it's not safe down there." |
| marrow | `marrow-3` | "A cart's a start. Get your carpenter to knock me up some shelves, and you'll see what I can really sell." |

## Already recorded

| Voice | Cards | Files |
|---|---|---|
| captain | `intro-1` to `intro-6`, `escape-3`, `cellar-1`, `odda-rescue-1`, `odda-rescue-2`, `tamsin-found-1`, `woods-families-1`, `woods-families-2`, `woods-wild-1` | `intro_1..6.m4a`, `escape_3.m4a`, `cellar_1.m4a`, `odda_rescue_1.m4a`, `odda_rescue_2.m4a`, `tamsin_found_1.m4a`, `woods_families_1/2.m4a`, `woods_wild_1.m4a` |
| odda | `odda-1` to `odda-4`, `kitchen-1`, `kitchen-2`, the teases, `ravine-lockpick-1` | `odda_1..4.m4a`, `kitchen_1/2.m4a`, `tease_1..4.m4a`, `tease_larder.m4a`, `ravine_lockpick_1.m4a` |
| tamsin | `tamsin-found-2`, `tamsin-1`, `tamsin-2`, `tamsin-hall-1` to `tamsin-hall-3` | `tamsin_found_2.m4a`, `tamsin_1/2.m4a`, `tamsin_hall_1..3.m4a` |
| marrow | `marrow-1`, `marrow-2` | `marrow_1.m4a`, `marrow_2.m4a` |
| hero_female / hero_male | `escape-2` (picked from the leader's name, `femaleNames`) | `escape_2_f.m4a`, `escape_2_m.m4a` |

`first-recruit` ("Someone followed you back from the woods…") is second-person narration with no voice slot.
