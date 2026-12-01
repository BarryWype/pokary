import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { newProfile, startingOffer } from '@/game/profile';
import { markCardSeen, newStory } from '@/game/story';
import { escapeCards, storyCards } from '@/content/story';
import { useGameStore } from '@/store/gameStore';

import Home from '@/app/index';
import Menu from '@/app/menu';

const mockRouter = { navigate: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), dismissAll: jest.fn(), push: jest.fn(), back: jest.fn() };
let mockRouteParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockRouteParams,
  usePathname: () => '/',
  usePreventRemove: () => {},
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual('react').useEffect(cb, []),
  Redirect: ({ href }: { href: string }) => jest.requireActual('react').createElement('Redirect', { href }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

const offer = startingOffer('repro');
const base = newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'repro');
// A mid-Act-I guild: escaped, cellar cleared, seen cards incl. a generated escape card.
const profile = {
  ...base,
  story: markCardSeen(markCardSeen({ ...newStory(), flags: { escaped: true, cellarCleared: true, oddaRescued: false } }, escapeCards(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id])[2]), storyCards['cellar-1']),
};

const textOf = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());

it('repro: settings (menu from game) then erase and start over', () => {
  act(() => {
    useGameStore.setState({ profile, run: null, offer: null, entered: true });
  });
  mockRouteParams = { from: 'game' };
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(<Menu />);
  });
  console.log('menu ok, has replay:', textOf(tree!).includes('Replay the story so far'));
  act(() => tree!.root.findAllByProps({ title: 'New game' })[0].props.onPress());
  act(() => tree!.root.findAllByProps({ title: 'Erase and start over' })[0].props.onPress());
  expect(useGameStore.getState().profile).toBeNull();
  expect(mockRouter.dismissAll).toHaveBeenCalled();
  // Now the app lands on Home with a fresh offer.
  act(() => {
    useGameStore.setState({ entered: true });
  });
  mockRouteParams = {};
  let home: ReactTestRenderer;
  act(() => {
    home = create(<Home />);
  });
  expect(textOf(home!)).toContain('Who carries you out?');
  // Pick three and play the escape cards.
  const ids = useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id);
  act(() => {
    for (const id of ids) home!.root.findAll((n) => n.props.accessibilityLabel === `Sheet: ${useGameStore.getState().offer!.find((r) => r.hero.id === id)!.hero.name}` && typeof n.props.onPress === 'function')[0].props.onPress();
  });
  act(() => home!.root.findAllByProps({ title: 'These three' })[0].props.onPress());
  const after = useGameStore.getState();
  expect(after.profile).not.toBeNull();
  expect(after.profile!.story.flags.escaped).toBe(true);
  console.log('home after pick ok; seenCards:', after.profile!.story.seenCards.length);
  // Advance the escape cards.
  for (let i = 0; i < 6; i++) {
    const goOn = home!.root.findAllByProps({ title: 'Go on' });
    if (goOn.length === 0) break;
    act(() => goOn[0].props.onPress());
  }
  console.log('seenCards after cards:', useGameStore.getState().profile!.story.seenCards.length);
  console.log('REPRO OK');
});
