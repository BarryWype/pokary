import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { fightRules } from '@/content/fight';
import { specials } from '@/content/specials';
import { neighbours } from '@/game/dungeon/generate';
import { enterRoom, startRun } from '@/game/dungeon/run';
import { specialTarget } from '@/game/fight/fight';
import { newProfile, startingOffer } from '@/game/profile';
import type { SpecialId } from '@/game/types';
import { useGameStore } from '@/store/gameStore';

import { TavernPanel } from '@/components/village/TavernPanel';

import Fight from '@/app/run/fight';

// Holding a special, a hero or an enemy opens a read-only panel; the clock
// waits while it is up and runs on as it was (paused, 1x, 2x) when it closes.

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: jest.fn(), replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), dismissAll: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/run/fight',
  usePreventRemove: () => {},
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual('react').useEffect(cb, []),
  Redirect: ({ href }: { href: string }) => jest.requireActual('react').createElement('Redirect', { href }),
}));

const offer = startingOffer('inspect');
const fresh = { ...newProfile(offer, [offer[0].hero.id, offer[3].hero.id, offer[4].hero.id], 'inspect'), seenTutorial: true };
const profile = { ...fresh, story: { ...fresh.story, flags: { ...fresh.story.flags, escaped: true, cellarCleared: true, oddaRescued: true } } };
const inFight = () => {
  const run = startRun(profile.roster, profile.squad, 'cave', 'inspect-run');
  const room = neighbours(run.map.doors, run.map.start).find((id) => run.map.rooms[id].type === 'fight')!;
  return enterRoom(run, profile.roster, room);
};

let screen: ReactTestRenderer | null = null;
const open = () => {
  act(() => {
    useGameStore.setState({ profile, run: inFight() });
  });
  act(() => {
    screen = create(<Fight />);
  });
  return screen!;
};
const clock = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON()).match(/\d+:\d\d/)?.[0];
const byTestId = (tree: ReactTestRenderer, id: string) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onLongPress === 'function')[0];
const press = (tree: ReactTestRenderer, label: string) => act(() => tree.root.findAllByProps({ accessibilityLabel: label })[0].props.onPress());
const panel = (tree: ReactTestRenderer, kind: string) => tree.root.findAll((n) => n.props.testID === `inspect-${kind}`).length > 0;
const close = (tree: ReactTestRenderer) => press(tree, 'Close the dialog');

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => screen?.unmount());
  screen = null;
  jest.useRealTimers();
});

describe('holding to inspect in a fight', () => {
  it('stops the clock while an enemy panel is up, then plays on', () => {
    const tree = open();
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 10));
    expect(clock(tree)).toBe('0:01');
    act(() => byTestId(tree, 'enemy-0').props.onLongPress());
    expect(panel(tree, 'enemy')).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain('Attacks');
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 30));
    expect(clock(tree)).toBe('0:01');
    close(tree);
    expect(panel(tree, 'enemy')).toBe(false);
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 10));
    expect(clock(tree)).toBe('0:02');
  });

  it('keeps a paused fight paused and a fast one fast after the panel closes', () => {
    const tree = open();
    press(tree, 'Pause');
    act(() => byTestId(tree, 'hero-0').props.onLongPress());
    expect(panel(tree, 'hero')).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain('Equipment');
    close(tree);
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 20));
    expect(clock(tree)).toBe('0:00');

    press(tree, 'Double speed');
    const special = tree.root.findAll((n) => typeof n.props.onLongPress === 'function' && n.props.accessibilityRole === 'button' && n.props.testID === undefined)[0];
    act(() => special.props.onLongPress());
    expect(panel(tree, 'special')).toBe(true);
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 20));
    expect(clock(tree)).toBe('0:00');
    close(tree);
    // 2x: ten ticks in half the time.
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 5));
    expect(clock(tree)).toBe('0:01');
  });
});

describe('playing a special without picking', () => {
  it('queues it at once, an enemy one aimed at the enemy the party is hitting', () => {
    const tree = open();
    const columns = () => tree.root.findAll((n) => typeof n.props.onSpecial === 'function' && n.props.hero);
    const playable = columns().filter((c) => c.props.hero.specialReady && c.props.hero.special && specialTarget(specials[c.props.hero.special as SpecialId]) !== 'fallenAlly');
    expect(playable.length).toBeGreaterThan(0);
    for (const column of playable) act(() => column.props.onSpecial(column.props.hero.heroId));
    const queued = columns().filter((c) => c.props.queuedSpecial);
    expect(queued.map((c) => c.props.hero.heroId)).toEqual(playable.map((c) => c.props.hero.heroId));
    expect(JSON.stringify(tree.toJSON())).not.toContain('Tap an enemy');
  });
});

describe('a tavern recruit', () => {
  it('opens their details on a tap, and joins only on Hire', () => {
    const recruit = startingOffer('tavern-details')[0];
    const withOffer = { ...profile, gold: 500, tavern: { offer: [recruit], hired: [false] }, story: { ...profile.story, flags: { ...profile.story.flags, kitchenOpen: true } } };
    act(() => {
      useGameStore.setState({ profile: withOffer, run: null });
    });
    act(() => {
      screen = create(<TavernPanel onClose={() => {}} />);
    });
    const tree = screen!;
    const heroes = () => useGameStore.getState().profile!.roster.heroes.length;
    const before = heroes();
    press(tree, `${recruit.hero.name}: details`);
    const shown = JSON.stringify(tree.toJSON());
    expect(shown).toContain('Stats');
    expect(shown).toContain('Special');
    expect(shown).toContain('Equipment');
    expect(heroes()).toBe(before);
    press(tree, 'Cancel');
    expect(heroes()).toBe(before);
    press(tree, `${recruit.hero.name}: details`);
    act(() => tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`Hire ${recruit.hero.name}`))[0].props.onPress());
    expect(heroes()).toBe(before + 1);
  });
});
