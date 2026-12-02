import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';

import { introCards, type StoryCardDef } from '@/content/story';

import { StoryCard } from './StoryCard';

// Jest's asset transformer returns 1 for every require(), so give the test cards distinct voices.
const voiced = (n: number): StoryCardDef[] => introCards.slice(0, n).map((c, i) => ({ ...c, voice: `voice-${i}` as unknown as AudioSource }));

// expo-audio is mocked in jest.setup.ts; these tests drive its player/status mocks directly.
// Note: StoryCard's module-level "audio unlocked" flag persists across tests in this file, so the
// Begin-card test (web only) must run first; the later tests run with audio already unlocked (no Begin card).

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduceMotion };
});

const baseStatus = {
  id: 'p',
  currentTime: 0,
  playbackState: 'idle',
  timeControlStatus: 'paused',
  reasonForWaitingToPlay: '',
  mute: false,
  duration: 0,
  playing: false,
  loop: false,
  didJustFinish: false,
  isBuffering: false,
  isLoaded: false,
  playbackRate: 1,
  shouldCorrectPitch: true,
  isLive: false,
  currentOffsetFromLive: null,
  error: null,
};

const makePlayer = () => ({
  id: 'p',
  currentStatus: { ...baseStatus },
  play: jest.fn(),
  pause: jest.fn(),
  replace: jest.fn(),
  remove: jest.fn(),
  seekTo: jest.fn(async () => {}),
  addListener: jest.fn(() => ({ remove: jest.fn() })),
});
type Player = ReturnType<typeof makePlayer>;

let tree: ReactTestRenderer | null = null;
let player: Player;
let status: typeof baseStatus;
const render = (cards: StoryCardDef[], onShow?: (card: StoryCardDef) => void, onDone?: () => void) => {
  act(() => {
    tree = create(<StoryCard cards={cards} onShow={onShow} onDone={onDone ?? (() => {})} />);
  });
  return tree!;
};
const textOf = () => JSON.stringify(tree!.toJSON());

beforeEach(() => {
  player = makePlayer();
  status = { ...baseStatus, isLoaded: true };
  jest.mocked(useAudioPlayer).mockReturnValue(player as never);
  jest.mocked(useAudioPlayerStatus).mockImplementation(() => status as never);
  mockReduceMotion = false;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

describe('StoryCard voice playback', () => {
  it('on the web, opens a voiced sequence on the Begin card, and the tap plays the player’s initial source without replace()', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const shown: string[] = [];
    const t = render(voiced(2), (c) => shown.push(c.id));
    // The Begin card: one button, no story text.
    expect(t.root.findAllByProps({ title: 'Begin' })).toHaveLength(1);
    expect(textOf()).not.toContain('black tide');
    // The player was created with the first voiced card as its initial source.
    expect(useAudioPlayer).toHaveBeenCalledWith('voice-0');
    act(() => t.root.findAllByProps({ title: 'Begin' })[0].props.onPress());
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(player.replace).not.toHaveBeenCalled();
    expect(shown).toEqual(['intro-1']);
    expect(textOf()).toContain('black tide');
  });

  it('swaps the source for later cards and plays only once it has loaded', () => {
    // Audio was unlocked by the test above: no Begin card, the first card plays straight from the initial source.
    const t = render(voiced(2));
    expect(t.root.findAllByProps({ title: 'Begin' })).toHaveLength(0);
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(player.replace).not.toHaveBeenCalled();
    // Advance to intro-2: the source is swapped in, but play() waits for the load.
    status = { ...status, isLoaded: false };
    act(() => t.root.findAllByProps({ title: 'Go on' })[0].props.onPress());
    expect(player.replace).toHaveBeenCalledWith('voice-1');
    expect(player.play).toHaveBeenCalledTimes(1);
    // Still loading: no play. Loaded: play.
    act(() => {
      status = { ...status, isLoaded: true };
      t.update(<StoryCard cards={voiced(2)} onDone={() => {}} />);
    });
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('falls back to text-only when play() throws: the card shows its lines and "Go on" still ends the sequence', () => {
    player.play.mockImplementation(() => {
      throw new Error('autoplay blocked');
    });
    let done = false;
    const t = render(voiced(1), undefined, () => {
      done = true;
    });
    expect(textOf()).toContain('black tide');
    act(() => t.root.findAllByProps({ title: 'Go on' })[0].props.onPress());
    expect(done).toBe(true);
  });

  it('shows a mute toggle only on voiced cards; a tap mutes the player without advancing, and is remembered', () => {
    // Audio is unlocked by the tests above: no Begin card.
    const plain: StoryCardDef = { id: 'plain', speaker: null, portrait: null, lines: ['No voice here.'] };
    const t = render([...voiced(1), plain]);
    const toggle = () => t.root.findAll((n) => n.props.accessibilityLabel === 'Mute narration' || n.props.accessibilityLabel === 'Unmute narration');
    expect(toggle().length).toBeGreaterThan(0);
    expect(player).toHaveProperty('muted', false);
    act(() => toggle()[0].props.onPress());
    expect(player).toHaveProperty('muted', true);
    expect(textOf()).toContain('black tide');
    expect(t.root.findAll((n) => n.props.accessibilityLabel === 'Unmute narration').length).toBeGreaterThan(0);
    // The unvoiced card has no toggle.
    act(() => t.root.findAllByProps({ title: 'Go on' })[0].props.onPress());
    expect(textOf()).toContain('No voice here.');
    expect(toggle()).toHaveLength(0);
    // A new sequence starts muted, then unmutes on a tap.
    act(() => tree?.unmount());
    const again = render(voiced(1));
    expect(player).toHaveProperty('muted', true);
    act(() => again.root.findAll((n) => n.props.accessibilityLabel === 'Unmute narration')[0].props.onPress());
    expect(player).toHaveProperty('muted', false);
  });
});
