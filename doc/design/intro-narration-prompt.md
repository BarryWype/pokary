# Voiced intro narration — implementation prompt

Add a voiced, six-paragraph narration to the start of a new game. Each paragraph shows on screen while its audio plays, then advances to the next one. It fits into the Act I part 1 escape (see `doc/design/act-one-part-1-prompt.md` §4.2): it **replaces** escape cards 1 and 4 and **wraps around** the pick, so the story is told once and in order.

Keep it small: reuse `StoryCard` and `StoryCardDef`, and add no new screen.

## 1. Assets

- The files are in `assets/audio/narration/intro_01` to `intro_06`, one per paragraph, in order.
- If they are WAV, convert them to mono AAC `.m4a` at about 64 kbps (`ffmpeg -i intro_01.wav -ac 1 -c:a aac -b:a 64k intro_01.m4a`), then delete the WAVs from `assets/` so they don't ship in the bundle. If they are already MP3 or M4A, use them as they are.
- Add `expo-audio` with `npx expo install expo-audio`. It is the SDK 58 audio module; don't use `expo-av`.

## 2. Content (`src/content/story.ts`)

- `StoryCardDef` gains `voice?: AudioSource` (from `expo-audio`).
- Add `introCards`. These are six cards with no speaker and no portrait. Their ids are `intro-1` to `intro-6`, each has a `require(...)` for its file, and each card's `lines` holds its paragraph exactly as written:
  1. They paid us to hold the pass. Then the lord's banners turned, and the warband came over the ridge like a black tide.
  2. We were twenty swords that morning. By nightfall, we were four. The rest stayed behind, so the rest of us could run.
  3. We ran through the night. The road gave out at a tavern on the edge of nowhere. The door hung open. The tables were broken. There was blood on the floor, and small, clawed tracks leading into the woods.
  4. Goblins. Scouts, for the warband that broke us.
  5. No coin. No banner. No company. Just three tired blades, a cold hearth, and a trail to follow.
  6. So we follow it.
- A voiced card can be longer than the usual 1 to 3 lines, so card 3 shows whole. Paragraphs 5 and 6 stay as two separate cards, since they are two separate files.
- The escape cards change. `escape-1` ("The lord's men opened the gate…") and `escape-4` ("At dawn, a tavern…") are removed, because the narration tells both. `escape-2` (the picked hero speaks) and `escape-3` (the names of the heroes left behind) stay as they are.
- Register the intro cards with `storyCards` (or wherever `game/menu.ts` resolves seen ids) so that the replay can find them.

## 3. Order on a new game

1. `intro-1`, `intro-2` play as a cold open, before the "Who carries you out?" screen. Paragraph 2 ends on "the rest stayed behind", which leads into the pick.
2. The pick, as it works today.
3. `escape-2`, `escape-3`. These are not voiced.
4. `intro-3` to `intro-6`.
5. The hall opens on the dark inn and `story.flags.escaped` is set, as it is today.

Each card is added to `story.seenCards` when it is shown, as today. If the app restarts partway through, no card plays twice.

## 4. Playback (`StoryCard`)

- When a card has a `voice`, its audio plays as the card appears. When the audio finishes, the card waits about 600 ms and then advances on its own. A card without a voice behaves as it does today.
- A tap anywhere, or "Go on", stops the current audio and advances at once. "Skip" stops the audio and ends the whole sequence (`onDone`). The skipped cards still count as seen.
- Use one `useAudioPlayer` and swap its source for each card, rather than one player per card. Release the player on unmount, so that no audio carries on into the hall.
- **Autoplay.** Browsers, and iOS on the web, block audio that doesn't start from a user gesture, and a new game can open with no tap first. The sequence therefore starts with a plain "Begin" card: a dark screen with one button and no text. The tap on that button starts `intro-1`'s audio inside the press handler, which unlocks audio for the rest of the sequence. Use the same rule on every platform, so it behaves the same everywhere. If `play()` throws or reports an error, the cards fall back to text-only with a "Go on" button. Never block on the audio.
- **Silent mode.** Call `setAudioModeAsync({ playsInSilentMode: false })`, so that the iOS ring/silent switch mutes the narration. The text still shows and still advances on a tap.
- **Loading.** The files are small and bundled, so there is no loading screen. While the "Begin" card is up, preload `intro_01` and `intro_02`. If a card's audio isn't ready within about 1.5 s, show its text with "Go on" and let the player read it.
- Honour reduce-motion for the fade, as `StoryCard` already does.

## 5. Replay the story so far

- The menu's replay already plays the seen cards in order. The intro cards are in `seenCards`, so they replay in the same order as on a new game, with their audio. The replay also starts with the "Begin" card, which unlocks audio on the web.
- The replay changes no state, as today.

## 6. Don't

- Don't add music, a volume setting or subtitles options.
- Don't voice any other card.
- Don't change the pick screen beyond §3.

## Report back

Report the files you touched, the audio format you shipped and the bundle size it added, whether audio started on web, iOS and Android, and anything you changed from this prompt and why.
