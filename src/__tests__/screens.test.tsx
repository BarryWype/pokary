import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { fightRules } from '@/content/fight';
import { familyById, type FamilyId } from '@/content/families';
import { heroClasses } from '@/content/heroes';
import { gearName, itemById } from '@/content/lookup';
import { roomMarks } from '@/content/ui';
import { GameIcon } from '@/components/GameIcon';
import { HeroCard } from '@/components/HeroCard';
import { StoryCard } from '@/components/StoryCard';
import { PixelFx } from '@/components/fx/PixelFx';
import { BottomNav } from '@/components/village/BottomNav';
import { TavernPanel } from '@/components/village/TavernPanel';
import { GlobalNav } from '@/components/village/GlobalNav';
import { doorId, neighbours } from '@/game/dungeon/generate';
import { changeLabel } from '@/components/FamilyTags';
import { equipFromBag } from '@/game/equipment/bag';
import { equipFamilyChanges, familyMeter, gearFamilyTags, heroFamilyTags, partyFamilies, previewHeroIds } from '@/game/families/families';
import { canEnter, enterRoom, knowledge, squadFamilyCount, startRun } from '@/game/dungeon/run';
import { migrateV4toV5 } from '@/game/migrations';
import { newProfile, startingOffer } from '@/game/profile';
import type { GearDef } from '@/game/types';
import { useGameStore } from '@/store/gameStore';

import Dishes from '@/app/dishes';
import Home from '@/app/index';
import HeroSheet from '@/app/hero';
import Inventory from '@/app/inventory';
import Location from '@/app/location';
import Menu from '@/app/menu';
import Fight from '@/app/run/fight';
import RunMap from '@/app/run/map';
import RoomChoice from '@/app/run/room';
import RunSummary from '@/app/run/summary';
import Shop from '@/app/shop';
import Squad from '@/app/squad';

const mockRouter = { navigate: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), dismissAll: jest.fn(), push: jest.fn(), back: jest.fn() };
let mockRouteParams: Record<string, string> = {};
let mockPathname = '/';
let mockReduceMotion = false;
let mockFocused = true;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduceMotion };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockRouteParams,
  usePathname: () => mockPathname,
  usePreventRemove: () => {},
  useIsFocused: () => mockFocused,
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual('react').useEffect(cb, []),
  Redirect: ({ href }: { href: string }) => jest.requireActual('react').createElement('Redirect', { href }),
}));

const offer = startingOffer('screens');
const freshProfile = { ...newProfile(offer, [offer[0].hero.id, offer[3].hero.id, offer[4].hero.id], 'screens'), seenTutorial: true };
/** The usual test guild: past the escape, the cellar and Odda's rescue, with Act II open, so the world is as open as these tests need. */
const profile = { ...freshProfile, seenMapLegend: true, story: { ...freshProfile.story, flags: { ...freshProfile.story.flags, escaped: true, cellarCleared: true, oddaRescued: true, actTwo: true } } };
const fresh = () => startRun(profile.roster, profile.squad, 'cave', 'screens-run');
/** The run inside the fight room next to the way in. */
const inFight = () => {
  const run = fresh();
  const room = neighbours(run.map.doors, run.map.start).find((id) => run.map.rooms[id].type === 'fight')!;
  return enterRoom(run, profile.roster, room);
};

let screen: ReactTestRenderer | null = null;
const render = (element: React.ReactElement) => {
  act(() => {
    screen = create(element);
  });
  return screen!;
};
const textOf = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());

beforeEach(() => {
  jest.useFakeTimers();
  mockRouteParams = {};
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
});
afterEach(() => {
  act(() => screen?.unmount());
  screen = null;
  jest.useRealTimers();
});

describe('the screens', () => {
  it('opens every launch on the main menu', () => {
    act(() => {
      useGameStore.setState({ profile, run: null, offer: null, entered: false });
    });
    expect(textOf(render(<Home />))).toContain('/menu');
  });

  it('offers Continue on the menu only with a save, and asks before a new game erases it', () => {
    act(() => {
      useGameStore.setState({ profile: null, run: null, offer: null, entered: false });
    });
    const empty = render(<Menu />);
    expect(empty.root.findAllByProps({ title: 'Continue' })).toHaveLength(0);
    // No save: a new game starts at once.
    act(() => empty.root.findAllByProps({ title: 'New game' })[0].props.onPress());
    expect(useGameStore.getState()).toMatchObject({ entered: true });
    expect(useGameStore.getState().offer).not.toBeNull();
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    act(() => empty.unmount());

    act(() => {
      useGameStore.setState({ profile, run: fresh(), offer: null, entered: false });
    });
    const menu = render(<Menu />);
    expect(menu.root.findAllByProps({ title: 'Continue' }).length).toBeGreaterThan(0);
    expect(textOf(menu)).toContain('Show the map legend again');
    // A save: a new game asks first; keeping it changes nothing.
    act(() => menu.root.findAllByProps({ title: 'New game' })[0].props.onPress());
    expect(textOf(menu)).toContain('will be erased');
    act(() => menu.root.findAllByProps({ title: 'Keep my game' })[0].props.onPress());
    expect(useGameStore.getState().profile).toBe(profile);
    act(() => menu.root.findAllByProps({ title: 'New game' })[0].props.onPress());
    act(() => menu.root.findAllByProps({ title: 'Erase and start over' })[0].props.onPress());
    expect(useGameStore.getState()).toMatchObject({ profile: null, run: null, entered: true });
    act(() => {
      useGameStore.setState({ profile, run: null, offer: null });
    });
    act(() => menu.root.findAllByProps({ title: 'Continue' })[0].props.onPress());
    expect(useGameStore.getState().entered).toBe(true);
  });

  it('shows Resume on the menu opened from the game, which closes it', () => {
    act(() => {
      useGameStore.setState({ profile, run: fresh(), offer: null, entered: true });
    });
    mockRouteParams = { from: 'game' };
    const menu = render(<Menu />);
    expect(menu.root.findAllByProps({ title: 'Continue' })).toHaveLength(0);
    act(() => menu.root.findAllByProps({ title: 'Resume' })[0].props.onPress());
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('waits for the new-game screen to be focused before the cold open (Erase and start over renders it under the menu)', () => {
    act(() => {
      useGameStore.setState({ profile: null, run: null, offer, entered: true, pendingSeen: [] });
    });
    mockFocused = false;
    try {
      const home = render(<Home />);
      expect(textOf(home)).not.toContain('black tide');
      expect(useGameStore.getState().pendingSeen).toEqual([]);
      mockFocused = true;
      act(() => home.update(<Home />));
      expect(textOf(home)).toContain('black tide');
      expect(useGameStore.getState().pendingSeen).toEqual(['intro-1']);
    } finally {
      mockFocused = true;
    }
  });

  it('plays the voiced intro around the new-game pick, recording every card as seen', () => {
    act(() => {
      useGameStore.setState({ profile: null, run: null, offer, entered: true, pendingSeen: [] });
    });
    const home = render(<Home />);
    // On iOS and Android the cold open starts straight on intro-1 (the "Begin" tap is for the web only).
    expect(home.root.findAllByProps({ title: 'Begin' })).toHaveLength(0);
    expect(textOf(home)).toContain('black tide');
    expect(useGameStore.getState().pendingSeen).toEqual(['intro-1']);
    // Skipping the rest of the cold open still counts the skipped card as seen.
    act(() => home.root.findAllByProps({ accessibilityLabel: 'Skip the story' })[0].props.onPress());
    expect(useGameStore.getState().pendingSeen).toEqual(['intro-1', 'intro-2']);
    // The pick, as today.
    const heroes = home.root.findAllByType(HeroCard);
    act(() => {
      heroes[0].props.onPress();
      heroes[1].props.onPress();
      heroes[2].props.onPress();
    });
    act(() => home.root.findAllByProps({ title: 'These three' })[0].props.onPress());
    // After the pick: the escape cards, then intro-3; the hall opens escaped.
    expect(textOf(home)).toContain('the company now');
    expect(useGameStore.getState().profile!.story.flags.escaped).toBe(true);
    const goOn = () => act(() => home.root.findAllByProps({ title: 'Go on' })[0].props.onPress());
    goOn(); // escape-2 → escape-3
    expect(textOf(home)).toContain('turn back toward the gap');
    goOn(); // escape-3 → intro-3
    expect(textOf(home)).toContain('clawed tracks');
    goOn(); // done: the hall (intro-4 to intro-6 wait for the cellar)
    expect(home.root.findAllByProps({ title: 'Go on' })).toHaveLength(0);
    const seen = useGameStore.getState().profile!.story.seenCards;
    // The cold open merged in first, then the post-pick cards in order.
    expect(seen).toHaveLength(5);
    expect(seen.slice(0, 2)).toEqual(['intro-1', 'intro-2']);
    expect(seen.slice(2).map((e) => (e.startsWith('{') ? JSON.parse(e).id : e))).toEqual(['escape-2', 'escape-3', 'intro-3']);
  });

  it('pauses a fight while its cog opens the menu', () => {
    act(() => {
      useGameStore.setState({ profile, run: inFight(), entered: true });
    });
    const tree = render(<Fight />);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Settings' })[0].props.onPress());
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/menu', params: { from: 'game' } });
    const shown = textOf(tree);
    act(() => jest.advanceTimersByTime(fightRules.roundMs * 3));
    expect(textOf(tree)).toBe(shown);
  });

  it('offers the base-class heroes to a new player, then shows the hall', () => {
    act(() => {
      useGameStore.setState({ profile: null, run: null, offer, entered: true });
    });
    expect(textOf(render(<Home />))).toContain(`${offer.length} mercenaries ask for work`);
    act(() => screen!.unmount());
    act(() => {
      useGameStore.setState({ profile, offer: null });
    });
    expect(textOf(render(<Home />))).toContain('Dungeons');
  });

  it('has a bottom nav on the hall: Roster, Inventory, Dungeons, Settings', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const tree = render(<Home />);
    const nav = tree.root.find((n) => n.props.testID === 'hall-nav');
    const entry = (label: string) => nav.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];
    const labels = nav.findAll((n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel);
    expect([...new Set(labels)]).toEqual(['Roster', 'Inventory', 'Dungeons', 'Settings']);
    // The selected look follows the open panel: nothing on the overview, Roster with the roster open.
    const selected = () => ['Roster', 'Inventory', 'Dungeons', 'Settings'].filter((l) => entry(l).props.accessibilityState?.selected);
    expect(selected()).toEqual([]);
    // The default panel is the guild overview, with the squad at a glance and the objective line in the hint's place.
    expect(textOf(tree)).toContain('The Guild Hall');
    expect(textOf(tree)).toContain('The squad');
    expect(textOf(tree)).toContain('Hunt the woods: Odda needs meat.');
    // Roster swaps in the hero list (no Squad button any more), and a second tap goes back.
    act(() => entry('Roster').props.onPress());
    expect(selected()).toEqual(['Roster']);
    expect(tree.root.findAllByProps({ title: 'Squad' })).toHaveLength(0);
    expect(textOf(tree)).not.toContain('The squad');
    act(() => entry('Roster').props.onPress());
    expect(textOf(tree)).toContain('The squad');
    expect(selected()).toEqual([]);
    // Inventory and Dungeons swap the hall's lower panel in place (the frieze stays); a second tap goes back.
    act(() => entry('Inventory').props.onPress());
    expect(selected()).toEqual(['Inventory']);
    expect(textOf(tree)).not.toContain('The squad');
    act(() => entry('Inventory').props.onPress());
    expect(selected()).toEqual([]);
    expect(textOf(tree)).toContain('The squad');
    act(() => entry('Dungeons').props.onPress());
    expect(selected()).toEqual(['Dungeons']);
    expect(textOf(tree)).toContain('The Gnawing Caves');
    act(() => entry('Dungeons').props.onPress());
    expect(selected()).toEqual([]);
    // Settings opens the main menu (/menu, from main-menu); Dungeons waits for a squad.
    expect(entry('Settings').props.disabled).toBe(false);
    act(() => entry('Settings').props.onPress());
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/menu', params: { from: 'game' } });
    act(() => tree.unmount());
    act(() => {
      useGameStore.setState({ profile: { ...profile, squad: [] } });
    });
    const empty = render(<Home />);
    const setOut = empty.root.find((n) => n.props.testID === 'hall-nav').findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Dungeons')[0];
    expect(setOut.props.disabled).toBe(true);
  });

  it('opens the hall’s building panels from the frieze and renovates the inn (workshop built)', () => {
    act(() => {
      // The renovation costs gold and stone now (act-one-part-3 §6).
      useGameStore.setState({ profile: { ...profile, gold: 100, materials: { ...profile.materials, stone: 10 }, buildings: { workshop: { state: 'built' } }, story: { ...profile.story, flags: { ...profile.story.flags, kitchenOpen: true, tamsinRescued: true, marrowRescued: true } } }, run: null });
    });
    const tree = render(<Home />);
    expect(textOf(tree)).toContain('Dungeons');
    expect(textOf(tree)).toContain('Hollowmere');
    // The frieze measures its width on layout; feed it a 390 pt phone.
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).toContain('Looking for work');
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Renovate: Patch the roof' })[0].props.onPress());
    const after = useGameStore.getState().profile!;
    expect(after.innTier).toBe(1);
    expect(after.gold).toBe(20);
    // Tapping the open building again closes back to the guild overview.
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).toContain('The Guild Hall');
    // The shop spot is Marrow's cart at tier 0 (act-one-part-3-shop-cart-prompt.md §2); it opens the store panel, the site a locked one.
    act(() => tree.root.findAllByProps({ accessibilityLabel: "Marrow's cart, shop" })[0].props.onPress());
    expect(textOf(tree)).toContain("Marrow's Goods");
    expect(textOf(tree)).toContain('Tap an item to see what it does.');
    act(() => screen!.unmount());
    const tree2 = render(<Home />);
    act(() => {
      for (const node of tree2.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree2.root.findAllByProps({ accessibilityLabel: 'Empty site' })[0].props.onPress());
    expect(textOf(tree2)).toContain('Could become');
  });

  it('opens the tavern for a version 4 save (no tavern field) after its migration step — no crash', () => {
    // A v4 save as the guild-village build wrote it: innTier present, no tavern.
    const { tavern: _tavern, ...v4profile } = profile;
    const migrated = migrateV4toV5({ offer: null, profile: v4profile, run: null } as never);
    expect(migrated.profile!.tavern).toEqual({ offer: [], hired: [] });
    const opened = { ...migrated.profile!, story: { ...migrated.profile!.story, flags: { ...migrated.profile!.story.flags, kitchenOpen: true } } };
    act(() => {
      useGameStore.setState({ profile: opened, run: null });
    });
    const tree = render(<Home />);
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).toContain('Looking for work');
  });

  it('sends a run in progress back to the map when the app opens', () => {
    act(() => {
      useGameStore.setState({ profile, run: fresh(), entered: true });
    });
    expect(textOf(render(<Home />))).toContain('/run/map');
  });

  it('does not crash when the save is erased while the hall and squad screens are still mounted under the menu', () => {
    act(() => {
      useGameStore.setState({ profile, run: null, entered: true });
    });
    const home = render(<Home />);
    const squad = render(<Squad />);
    expect(textOf(home)).toContain('Hollowmere');
    // "Erase and start over" from the menu nulls the profile while both screens stay mounted.
    act(() => {
      useGameStore.getState().newGame();
    });
    expect(useGameStore.getState().profile).toBeNull();
    // The hall swaps to the new-game screen; the squad screen renders nothing instead of crashing.
    expect(textOf(home)).toContain('Who carries you out?');
    expect(textOf(squad)).toBe('null');
    act(() => {
      home.unmount();
      squad.unmount();
    });
  });

  it('shows the location and the squad', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    expect(textOf(render(<Location />))).toContain('The Gnawing Caves');
    act(() => screen!.unmount());
    expect(textOf(render(<Squad />))).toContain('Front row');
  });

  it('lights Dungeons in the bottom nav while the squad is picked, and on the way there', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const lit = (pathname: string) => {
      mockPathname = pathname;
      const tree = render(<GlobalNav />);
      const active = tree.root.findByType(BottomNav).props.active;
      act(() => tree.unmount());
      return active;
    };
    expect(lit('/location')).toBe('setOut');
    expect(lit('/squad')).toBe('setOut');
    expect(lit('/inventory')).toBe('inventory');
    mockPathname = '/';
  });

  it('opens a hero’s sheet by holding their card on the squad screen, with no Sheet button', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const tree = render(<Squad />);
    expect(tree.root.findAllByProps({ title: 'Sheet' })).toHaveLength(0);
    const hero = profile.roster.heroes[0];
    const card = tree.root.findAll((n) => typeof n.props.onLongPress === 'function' && n.props.accessibilityHint === 'Hold for the hero’s sheet')[0];
    act(() => card.props.onLongPress());
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/hero', params: { id: hero.id } });
  });

  it('shows the squad bonuses over the hero list, and empties them with the squad', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const tree = render(<Squad />);
    const strip = tree.root.findByProps({ testID: 'squad-bonuses' });
    // Every picked hero's class tag shows up among the squad's families.
    const carried = profile.squad.map((s) => familyById[heroClasses[profile.roster.heroes.find((h) => h.id === s.heroId)!.classId].familyTag].name);
    for (const name of carried) expect(strip.findAll((node) => node.props.accessibilityLabel?.startsWith(`${name}:`)).length).toBeGreaterThan(0);
    act(() => {
      useGameStore.setState({ profile: { ...profile, squad: [] } });
    });
    expect(textOf(tree)).toContain('Pick heroes to see the families they carry.');
  });

  it('flashes brass on the hall’s gold counter when gold is spent, and tags a knocked-out hero on the roster', () => {
    const hurt = { ...profile, wounds: { [profile.roster.heroes[0].id]: 9999 } };
    act(() => {
      useGameStore.setState({ profile: hurt, run: null, entered: true });
    });
    const tree = render(<Home />);
    act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Roster' && typeof n.props.onPress === 'function')[0].props.onPress());
    expect(textOf(tree)).toContain('Knocked out');
    const playing = () => tree.root.findAllByType(PixelFx).map((n) => n.props.name);
    expect(playing()).not.toContain('collect-burst');
    act(() => {
      useGameStore.setState({ profile: { ...hurt, gold: hurt.gold - 10 } });
    });
    expect(playing()).toContain('collect-burst');
  });

  it('puffs dust on a recruit’s card as they are hired', () => {
    const recruit = startingOffer('tavern-fx')[0];
    const withOffer = { ...profile, gold: 500, tavern: { offer: [recruit], hired: [false] }, story: { ...profile.story, flags: { ...profile.story.flags, kitchenOpen: true } } };
    act(() => {
      useGameStore.setState({ profile: withOffer, run: null, entered: true });
    });
    const tree = render(<TavernPanel onClose={() => {}} />);
    // Tapping the row opens the recruit's details; Hire there confirms.
    act(() => tree.root.findAllByProps({ accessibilityLabel: `${recruit.hero.name}: details` })[0].props.onPress());
    act(() => tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`Hire ${recruit.hero.name}`))[0].props.onPress());
    expect(tree.root.findAllByType(PixelFx).map((n) => n.props.name)).toContain('enemy-down');
  });

  it('shows a healing potion live in its slot on the hero sheet', () => {
    const hero = profile.roster.heroes[0];
    const potioned = { ...profile, roster: { ...profile.roster, heroes: profile.roster.heroes.map((h) => (h.id === hero.id ? { ...h, equipment: { ...h.equipment, consumable: 'healingPotion' } } : h)) } };
    act(() => {
      useGameStore.setState({ profile: potioned, run: null });
    });
    mockRouteParams = { id: hero.id };
    const tree = render(<HeroSheet />);
    expect(tree.root.findAllByType(PixelFx).map((n) => n.props.name)).toContain('potion');
  });

  it('glints brass on a bottom-nav tab as it becomes selected', () => {
    const nav = (active: 'roster' | 'inventory') => <BottomNav active={active} canSetOut settingsReady onPress={() => {}} />;
    const tree = render(nav('roster'));
    expect(tree.root.findAllByType(PixelFx)).toHaveLength(0);
    act(() => tree.update(nav('inventory')));
    expect(tree.root.findAllByType(PixelFx).map((n) => n.props.name)).toEqual(['nav-glint']);
    act(() => jest.advanceTimersByTime(1000));
    expect(tree.root.findAllByType(PixelFx)).toHaveLength(0);
  });

  it('burns two braziers by the menu title', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const tree = render(<Menu />);
    expect(tree.root.findAllByType(PixelFx).map((n) => n.props.name)).toEqual(['brazier', 'brazier']);
  });

  it('on the map, burns the torch chip (dimmer when torches run low), raises dust on a room walked into and glints a key on a door that opens', () => {
    const run = fresh();
    act(() => {
      useGameStore.setState({ profile, run });
    });
    const tree = render(<RunMap />);
    const playing = () => tree.root.findAllByType(PixelFx).map((n) => n.props.name);
    expect(playing()).toContain('torch');
    act(() => {
      useGameStore.setState({ run: { ...run, torches: 1 } });
    });
    expect(playing()).toContain('torch-low');
    expect(playing()).not.toContain('torch');
    const next = neighbours(run.map.doors, run.map.start)[0];
    act(() => {
      useGameStore.setState({ run: { ...run, at: next, visited: [...run.visited, next] } });
    });
    expect(playing()).toContain('enemy-down');
    const side = run.map.doors.find((door) => door.lock === 'side')!;
    act(() => {
      const now = useGameStore.getState().run!;
      useGameStore.setState({ run: { ...now, opened: [...now.opened, doorId(side)] } });
    });
    expect(playing()).toContain('key-glint');
  });

  it('in the endless woods: run 1 ends at the way out; run 2 plays the family tips once, and offers the free campfire and the way deeper', () => {
    // The first woods run (none banked yet): one stretch, its far room a way out, no campfire, no tips.
    const first = startRun(profile.roster, profile.squad, 'huntingWoods', 'screens-woods-1', {}, profile.story);
    expect(first.firstWoods).toBe(true);
    act(() => {
      useGameStore.setState({ profile, run: first });
    });
    const run1 = render(<RunMap />);
    expect(textOf(run1)).toContain('Stretch 1');
    expect(textOf(run1)).not.toContain('Wild answers them');
    act(() => run1.unmount());
    const deeper1 = Object.values(first.map.rooms).find((r) => r.type === 'deeper')!;
    const out1 = { ...first, visited: Object.keys(first.map.rooms), at: deeper1.id };
    act(() => {
      useGameStore.setState({ run: out1 });
    });
    const out = render(<RunMap />);
    expect(textOf(out)).toContain('The trail goes on, but not today.');
    act(() => out.root.findAllByProps({ accessibilityLabel: 'Head home' })[0].props.onPress());
    expect(useGameStore.getState().run!.status).toBe('won');
    act(() => out.unmount());

    // From the second run: the tips play once, and at the way deeper the campfire is free (before the kitchen) and the way on.
    const story2 = { ...profile.story, flags: { ...profile.story.flags, woodsFirstDone: true } };
    const woods = startRun(profile.roster, profile.squad, 'huntingWoods', 'screens-woods-2', {}, story2);
    act(() => {
      useGameStore.setState({ profile: { ...profile, story: story2 }, run: woods });
    });
    const tree = render(<RunMap />);
    expect(textOf(tree)).toContain('Stretch 1');
    // The captain's tips on the woods' threats play (Wild for beasts, Watch for the dark), and are kept as seen.
    expect(textOf(tree)).toContain('Wild answers them');
    expect(useGameStore.getState().profile!.story.seenCards).toContain('woods-families-1');
    // At the way deeper: the campfire (free before the kitchen) and the way on.
    const deeper = Object.values(woods.map.rooms).find((r) => r.type === 'deeper')!;
    const there = { ...woods, visited: Object.keys(woods.map.rooms), at: deeper.id, loot: { ...woods.loot, materials: { meat: 4 } }, heroes: woods.heroes.map((h) => ({ ...h, hp: 5 })) };
    act(() => {
      useGameStore.setState({ profile: { ...useGameStore.getState().profile!, story: { ...story2, seenCards: ['woods-families-1', 'woods-families-2', 'woods-wild-1'] } }, run: there });
    });
    act(() => tree.unmount());
    const at = render(<RunMap />);
    expect(textOf(at)).toContain('The trail goes deeper');
    act(() => at.root.findAllByProps({ accessibilityLabel: 'Campfire · +30% HP' })[0].props.onPress());
    expect(useGameStore.getState().run!.loot.materials.meat).toBe(4);
    expect(useGameStore.getState().run!.campfire).toBe(true);
    act(() => at.root.findAllByProps({ accessibilityLabel: 'Go deeper' })[0].props.onPress());
    expect(useGameStore.getState().run!.stretch).toBe(2);
  });

  it('shows Tamsin’s room preview from the run’s start (dark included), plays his found cards at once, and offers fight or lure', () => {
    const heard = { ...profile.story, flags: { ...profile.story.flags, tamsinHeard: true } };
    const heardProfile = { ...profile, story: heard };
    const run = startRun(heardProfile.roster, heardProfile.squad, 'huntingWoods', 'screens-tamsin', {}, heard);
    const allyRoom = Object.values(run.map.rooms).find((r) => r.ally)!;
    act(() => {
      useGameStore.setState({ profile: heardProfile, run });
    });
    const tree = render(<RunMap />);
    // His room is still dark (never in view), but its door preview shows: the wolves and "Up a broken tree".
    const known = knowledge(run);
    expect(known[allyRoom.id]).toBe('dark');
    expect(textOf(tree)).toContain('Up a broken tree');
    // His found cards play at the run's start, not when the room comes into view.
    expect(useGameStore.getState().profile!.story.seenCards).toContain('tamsin-found-1');
    expect(useGameStore.getState().profile!.story.seenCards).not.toContain('tamsin-cry');
    act(() => tree.unmount());
    // Selecting his room shows both ways: fight, or lure for 3 meat (disabled when short).
    act(() => {
      const now = useGameStore.getState().run!;
      const door = now.map.doors.find((d) => d.a === allyRoom.id || d.b === allyRoom.id)!;
      const nextTo = door.a === allyRoom.id ? door.b : door.a;
      useGameStore.setState({ run: { ...now, visited: [...now.visited, nextTo], at: nextTo, loot: { ...now.loot, materials: { meat: 3 } } } });
    });
    const withCard = render(<RunMap />);
    act(() => {
      withCard.root.findAllByProps({ accessibilityLabel: `Unexplored room ${allyRoom.id}` })[0].props.onPress();
    });
    expect(textOf(withCard)).toContain('Lure them off · 3 meat');
    expect(textOf(withCard)).toContain('Fight the wolves');
    act(() => withCard.root.findAllByProps({ accessibilityLabel: 'Lure them off · 3 meat' })[0].props.onPress());
    expect(useGameStore.getState().run!.rescued).toBe('tamsin');
    expect(useGameStore.getState().run!.loot.materials.meat).toBe(0);
    expect(useGameStore.getState().profile!.story.flags.tamsinRescued).toBe(true);
  });

  it('plays the woods’ family tips and Wild’s first level as one sequence, so no card opens as another closes', () => {
    const o = startingOffer('woods-tips');
    const druid = o.find((r) => r.hero.classId === 'druid')!;
    const base = newProfile(o, [o[0].hero.id, o[1].hero.id, druid.hero.id], 'woods-tips');
    const prof = { ...base, seenTutorial: true, seenMapLegend: true, story: { ...base.story, flags: { ...base.story.flags, escaped: true, cellarCleared: true, oddaRescued: true } } };
    const woods = startRun(prof.roster, prof.squad, 'huntingWoods', 'woods-tips');
    expect(squadFamilyCount(woods, prof.roster, 'wild')).toBeGreaterThanOrEqual(2);
    act(() => {
      useGameStore.setState({ profile: prof, run: woods });
    });
    const tree = render(<RunMap />);
    // One story card on screen, holding all three cards in order.
    const cards = tree.root.findAllByType(StoryCard);
    expect(cards).toHaveLength(1);
    expect(cards[0].props.cards.map((c: { id: string }) => c.id)).toEqual(['woods-families-1', 'woods-families-2', 'woods-wild-1']);
    // Tapping through closes it for good, every card kept as seen.
    for (let i = 0; i < 3; i++) act(() => tree.root.findAllByProps({ accessibilityLabel: 'Go on' })[0].props.onPress());
    expect(tree.root.findAllByType(StoryCard)).toHaveLength(0);
    expect(useGameStore.getState().profile!.story.seenCards).toEqual(expect.arrayContaining(['woods-families-1', 'woods-families-2', 'woods-wild-1']));
  });

  it('draws the map, and sends a fight in progress to the fight screen', () => {
    act(() => {
      useGameStore.setState({ profile, run: fresh() });
    });
    expect(textOf(render(<RunMap />))).toContain('Leave with the loot');
    act(() => {
      useGameStore.setState({ run: inFight() });
    });
    expect(mockRouter.replace).toHaveBeenCalledWith('/run/fight');
  });

  it('shows the map legend on the first visit only, and asks before leaving with the loot', () => {
    act(() => {
      useGameStore.setState({ profile: { ...profile, seenMapLegend: undefined }, run: fresh() });
    });
    const tree = render(<RunMap />);
    expect(textOf(tree)).toContain('Reading the map');
    // Every mark a cleared room can show on the map is in the legend.
    for (const mark of Object.values(roomMarks)) expect(textOf(tree)).toContain(mark.name);
    // The legend sits over the whole screen, not inside the map panel that could clip it.
    const viewport = tree.root.find((n) => n.props.testID === 'map-viewport');
    expect(viewport.findAll((n) => n.props.testID === 'map-legend')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'map-legend').length).toBeGreaterThan(0);
    act(() => tree.root.findAllByProps({ title: 'Got it' })[0].props.onPress());
    expect(useGameStore.getState().profile!.seenMapLegend).toBe(true);
    expect(textOf(tree)).not.toContain('Reading the map');
    act(() => tree.unmount());
    const again = render(<RunMap />);
    expect(textOf(again)).not.toContain('Reading the map');
    // The ? button brings it back.
    act(() => again.root.findAllByProps({ accessibilityLabel: 'Map legend' })[0].props.onPress());
    expect(textOf(again)).toContain('Reading the map');
    // Tapping outside closes it.
    act(() => again.root.findAllByProps({ accessibilityLabel: 'Close the legend' })[0].props.onPress());
    expect(textOf(again)).not.toContain('Reading the map');
    // Leaving asks first: Stay keeps the run, Leave ends it.
    act(() => again.root.findAllByProps({ title: 'Leave with the loot' })[0].props.onPress());
    expect(useGameStore.getState().run!.status).toBe('exploring');
    act(() => again.root.findAllByProps({ title: 'Stay' })[0].props.onPress());
    act(() => again.root.findAllByProps({ title: 'Leave with the loot' })[0].props.onPress());
    act(() => again.root.findAllByProps({ title: 'Leave' })[0].props.onPress());
    expect(useGameStore.getState().run!.status).not.toBe('exploring');
  });

  it('on the map, scrolls natively both ways, and every room you can walk into opens, on-screen or not', () => {
    act(() => {
      useGameStore.setState({ profile: { ...profile, seenMapLegend: true }, run: fresh() });
    });
    const tree = render(<RunMap />);
    // A vertical scroller around a horizontal one: drags pan, taps reach the rooms.
    const scrollers = tree.root.findAll((n) => typeof n.type === 'string' && n.props.nestedScrollEnabled === true);
    expect(scrollers.map((n) => !!n.props.horizontal).sort()).toEqual([false, true]);
    // Scroll the map away from the party: the rooms stay drawn, and each one you can walk into still opens.
    const vertical = scrollers.find((n) => !n.props.horizontal)!;
    act(() => vertical.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 2000 } } }));
    const rooms = tree.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('Unexplored room'));
    expect(rooms.length).toBeGreaterThan(0);
    // The recentre button is there to bring the party back into view.
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Back to the party' }).length).toBeGreaterThan(0);
    // First tap on an enterable room selects it (highlighted, no card); the second tap walks in.
    const run0 = useGameStore.getState().run!;
    const known = knowledge(run0);
    const enterable = Object.values(run0.map.rooms).find((r) => known[r.id] === 'frontier' && canEnter(run0, r.id))!;
    const tile = () => tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === `Unexplored room ${enterable.id}`)[0];
    act(() => tile().props.onPress());
    expect(tree.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('Unexplored room') && n.props.accessibilityState?.selected)).toHaveLength(1);
    expect(textOf(tree)).not.toContain('A locked door');
    const before = useGameStore.getState().run!;
    act(() => tile().props.onPress());
    const after = useGameStore.getState().run!;
    expect(after.pending !== null || after.at !== before.at).toBe(true);
  });

  it('on the map, opens the inventory and each hero’s sheet', () => {
    act(() => {
      useGameStore.setState({ profile, run: fresh() });
    });
    const tree = render(<RunMap />);
    const inv = tree.root.findAllByProps({ title: 'Inventory' })[0];
    act(() => inv.props.onPress());
    expect(mockRouter.push).toHaveBeenCalledWith('/inventory');
    const heroId = useGameStore.getState().run!.heroes[0].heroId;
    const name = profile.roster.heroes.find((h) => h.id === heroId)!.name;
    const sheet = tree.root.findAllByProps({ accessibilityLabel: `Sheet: ${name}` })[0];
    act(() => sheet.props.onPress());
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/hero', params: { id: heroId } });
  });

  it('shows the hero’s action time on the sheet', () => {
    const heroes = profile.roster.heroes;
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    mockRouteParams = { id: heroes[1].id };
    const tree = render(<HeroSheet />);
    expect(textOf(tree)).toMatch(/Acts every \d+\.\d s/);
    act(() => tree.unmount());
  });

  it('lists the hero’s family tags on the sheet: the totals, and the class and pieces they come from', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const hero = profile.roster.heroes[0];
    mockRouteParams = { id: hero.id };
    const tree = render(<HeroSheet />);
    const totals = Object.entries(heroFamilyTags(profile.roster, hero)) as [FamilyId, number][];
    expect(totals.length).toBeGreaterThan(0);
    const card = tree.root.findByProps({ testID: 'hero-families' });
    for (const [family, count] of totals) expect(card.findAll((node) => node.props.accessibilityLabel?.startsWith(`${familyById[family].name}: ${count} tags`)).length).toBeGreaterThan(0);
    const text = textOf(tree);
    expect(text).toContain('Family tags');
    expect(text).toContain(familyById[heroClasses[hero.classId].familyTag].name);
    for (const uid of [hero.equipment.helmet, hero.equipment.weapon, hero.equipment.armor, hero.equipment.offhand]) {
      const piece = profile.roster.gear.find((g) => g.uid === uid);
      if (piece && gearFamilyTags(itemById[piece.itemId] as GearDef).length > 0) expect(text).toContain(gearName(piece));
    }
    act(() => tree.unmount());
  });

  it('steps to the next mercenary sheet, with no arrow on the last one', () => {
    const heroes = profile.roster.heroes;
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    mockRouteParams = { id: heroes[1].id };
    const tree = render(<HeroSheet />);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Next mercenary' })[0].props.onPress());
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/hero', params: { id: heroes[2].id } });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Back' })[0].props.onPress());
    expect(mockRouter.back).toHaveBeenCalled();
    act(() => tree.unmount());
    mockRouteParams = { id: heroes[2].id };
    const last = render(<HeroSheet />);
    expect(last.root.findAllByProps({ accessibilityLabel: 'Next mercenary' })).toHaveLength(0);
  });

  it('plays a fight tick by tick, saving only when an order is given, to its end on the run', () => {
    act(() => {
      useGameStore.setState({ profile, run: inFight() });
    });
    const tree = render(<Fight />);
    expect(textOf(tree)).toContain('0:00');
    const before = useGameStore.getState().run;
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 20));
    // Ticks alone don't write the save.
    expect(useGameStore.getState().run).toBe(before);
    expect(textOf(tree)).toContain('0:02');
    // An order does, with the tick it applied at.
    act(() => tree.root.findAll((n) => n.props.testID === 'enemy-0')[0].props.onPress());
    act(() => jest.advanceTimersByTime(fightRules.tickMs));
    expect(useGameStore.getState().run!.pending).toMatchObject({ kind: 'fight', tick: 21, inputs: [{ tick: 21 }] });
    act(() => jest.advanceTimersByTime(fightRules.tickMs * (fightRules.maxSeconds * 10 + 2)));
    expect(useGameStore.getState().run!.pending?.kind).not.toBe('fight');
  });

  it('shows each enemy’s intent with the hit it will deal', () => {
    act(() => {
      useGameStore.setState({ profile, run: inFight() });
    });
    const tree = render(<Fight />);
    const numbers = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'intent-damage');
    expect(numbers.length).toBeGreaterThan(0);
    for (const n of numbers) expect(String(n.props.children)).toMatch(/^\d+$/);
  });

  /** Plays a fight tick by tick, noting each effect that mounts and the token it mounts on. */
  const effectsOfFight = (ticks: number) => {
    act(() => {
      useGameStore.setState({ profile, run: inFight() });
    });
    const tree = render(<Fight />);
    const seen = new Set<string>();
    for (let i = 0; i < ticks; i++) {
      act(() => jest.advanceTimersByTime(fightRules.tickMs));
      for (const layer of tree.root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('fx-') && typeof n.type === 'string'))
        for (const fx of layer.findAllByType(PixelFx)) seen.add(`${layer.props.testID.slice(3)}:${fx.props.name}`);
    }
    return [...seen];
  };

  it('plays hits on the enemies struck and hurts on the heroes struck, over their tokens', () => {
    const seen = effectsOfFight(120);
    expect(seen.some((s) => /^e\d+:hit-spark$/.test(s))).toBe(true);
    expect(seen.some((s) => /^h\d+:hero-hurt$/.test(s))).toBe(true);
    // Hits only ever land on enemies, hurts on heroes.
    expect(seen.filter((s) => s.endsWith(':hit-spark')).every((s) => s.startsWith('e'))).toBe(true);
    expect(seen.filter((s) => s.endsWith(':hero-hurt')).every((s) => s.startsWith('h'))).toBe(true);
  });

  it('plays no effect when motion is reduced', () => {
    mockReduceMotion = true;
    try {
      expect(effectsOfFight(120)).toEqual([]);
    } finally {
      mockReduceMotion = false;
    }
  });

  it('drives the fight clock from the center controls: pause, play, double speed', () => {
    act(() => {
      useGameStore.setState({ profile, run: inFight() });
    });
    const tree = render(<Fight />);
    const clock = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })[0];
    act(() => clock('Pause').props.onPress());
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 30));
    expect(textOf(tree)).toContain('0:00');
    act(() => clock('Double speed').props.onPress());
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 5));
    expect(textOf(tree)).toContain('0:01');
    act(() => clock('Play').props.onPress());
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 5));
    expect(textOf(tree)).toContain('0:01');
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 5));
    expect(textOf(tree)).toContain('0:02');
  });

  it('shows a tapped focus and a lane swap at once, before the next tick plays them', () => {
    act(() => {
      useGameStore.setState({ profile, run: inFight() });
    });
    const tree = render(<Fight />);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Pause' })[0].props.onPress());
    const enemy = () => tree.root.find((n) => typeof n.type === 'string' && n.props.testID === 'enemy-0');
    act(() => tree.root.findAll((n) => n.props.testID === 'enemy-0')[0].props.onPress());
    expect(enemy().props.accessibilityLabel).toContain('focused');
    // Slide a back-row hero into the empty part of the front lane: only that hero moves, marked as moving.
    const tokens = () => tree.root.findAll((n) => typeof n.props.onDrop === 'function');
    const back = tokens().find((t) => t.props.hero.row === 'back')!;
    act(() => {
      back.props.onDrop(back.props.hero.heroId, 0, 0, 'front');
    });
    for (const t of tokens()) {
      const id = t.props.hero.heroId;
      if (id === back.props.hero.heroId) expect(t.props).toMatchObject({ moving: true, hero: { row: 'front' } });
      else expect(t.props.moving).toBe(false);
    }
  });

  it('greys a spent special and says why when it is tapped', () => {
    act(() => {
      useGameStore.setState({ profile, run: inFight() });
    });
    const tree = render(<Fight />);
    const counted = () =>
      tree.root.findAll((n) => typeof n.props.onSpecial === 'function' && Number.isFinite(n.props.hero.specialUses) && n.props.hero.specialUses > 0);
    const column = counted()[0];
    expect(column).toBeDefined();
    const heroId = column.props.hero.heroId;
    act(() => column.props.onSpecial(heroId));
    // A special that asks for a target waits on a tap; take the first enemy.
    const enemy = tree.root.findAll((n) => n.props.testID === 'enemy-0')[0];
    if (textOf(tree).includes('Tap an enemy')) act(() => enemy.props.onPress());
    act(() => jest.advanceTimersByTime(fightRules.roundMs));
    const spent = tree.root.findAll((n) => typeof n.props.onSpecial === 'function' && n.props.hero.heroId === heroId)[0];
    expect(spent.props.hero.specialReady).toBe(false);
    expect(spent.props.hero.specialCooldown).toBeGreaterThan(0);
    const button = spent.findAll((n) => n.props.accessibilityState?.disabled === true && typeof n.props.onPress === 'function')[0];
    act(() => button.props.onPress());
    expect(textOf(tree)).toMatch(/ready in \d+ s/);
  });

  it('shows the first-fight tutorial once: the fight waits for it, and dismissing marks it seen', () => {
    act(() => {
      useGameStore.setState({ profile: { ...profile, seenTutorial: false }, run: inFight() });
    });
    const tree = render(<Fight />);
    expect(textOf(tree)).toContain('Nothing acts on its own');
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 20));
    expect(useGameStore.getState().run!.pending).toMatchObject({ kind: 'fight', tick: 0 });
    const gotIt = tree.root.findAllByProps({ title: 'Got it' })[0];
    act(() => gotIt.props.onPress());
    expect(useGameStore.getState().profile!.seenTutorial).toBe(true);
    expect(textOf(tree)).not.toContain('Nothing acts on its own');
  });

  it('comes back to a lost fight paused at the tick it reached', () => {
    const run = inFight();
    act(() => {
      useGameStore.setState({ profile, run: { ...run, pending: { ...run.pending!, kind: 'fight', inputs: [], tick: 30 } as typeof run.pending } });
    });
    const tree = render(<Fight />);
    expect(textOf(tree)).toContain('0:03');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Play' }).length).toBeGreaterThan(0);
    act(() => jest.advanceTimersByTime(fightRules.tickMs * 30));
    expect(textOf(tree)).toContain('0:03');
  });

  it('shows a hero’s sheet — stats, passive and active, equipment — and equips a stash piece', () => {
    const banked = { ...profile, gold: 30, consumables: { firebomb: 1 }, roster: { ...profile.roster, gear: [...profile.roster.gear, offer[1].gear[0]] } };
    act(() => {
      useGameStore.setState({ profile: banked, run: null });
    });
    mockRouteParams = { id: profile.roster.heroes[0].id };
    const tree = render(<HeroSheet />);
    const text = textOf(tree);
    expect(text).toContain('Passive');
    expect(text).toContain('Active');
    expect(text).toContain('HP');
    expect(text).toContain('Equipment');
    expect(text).toContain('Inventory');
    // The equipped weapon shows in its socket (gear slots hold a piece uid, not an item id).
    const weaponUid = profile.roster.heroes[0].equipment.weapon!;
    const weaponEmoji = itemById[profile.roster.gear.find((g) => g.uid === weaponUid)!.itemId].emoji;
    const weaponSlot = tree.root.findAllByProps({ accessibilityLabel: 'Weapon slot' })[0];
    expect(weaponSlot.findAllByType(GameIcon).some((icon) => icon.props.emoji === weaponEmoji)).toBe(true);
    // Tap the weapon slot: the drawer opens on the bag, with the hero's weapon in the compare bar.
    const old = banked.roster.heroes[0].equipment.weapon!;
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Weapon slot' })[0].props.onPress());
    expect(textOf(tree)).toContain('Equipped');
    // The bag holds only gear nobody wears: no other hero's armour in it.
    const othersArmour = banked.roster.gear.find((g) => g.uid === banked.roster.heroes[1].equipment.armor)!;
    expect(tree.root.findAllByProps({ accessibilityLabel: gearName(othersArmour) })).toHaveLength(0);
    // A first tap compares it, a second equips it; the old weapon goes back to the bag.
    act(() => tree.root.findAllByProps({ accessibilityLabel: gearName(offer[1].gear[0]) })[0].props.onPress());
    expect(useGameStore.getState().profile!.roster.heroes[0].equipment.weapon).toBe(old);
    // Picked but not equipped: the slot still shows the worn weapon, the pick only in the compare bar.
    const pickedEmoji = itemById[offer[1].gear[0].itemId].emoji;
    const slotIcons = tree.root.findAllByProps({ accessibilityLabel: 'Weapon slot' })[0].findAllByType(GameIcon).map((icon) => icon.props.emoji);
    expect(slotIcons).toContain(weaponEmoji);
    if (pickedEmoji !== weaponEmoji) expect(slotIcons).not.toContain(pickedEmoji);
    expect(textOf(tree)).toContain('Tap an item to compare');
    act(() => tree.root.findAllByProps({ accessibilityLabel: gearName(offer[1].gear[0]) })[0].props.onPress());
    const after = useGameStore.getState().profile!;
    expect(after.roster.heroes[0].equipment.weapon).toBe(offer[1].gear[0].uid);
    expect(tree.root.findAllByProps({ accessibilityLabel: gearName(after.roster.gear.find((g) => g.uid === old)!) }).length).toBeGreaterThan(0);
    // A piece for another slot is greyed: selecting it shows why, and Equip stays off.
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Firebomb' })[0].props.onPress());
    expect(textOf(tree)).toContain('Goes in the consumable slot');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Equip' })[0].props.disabled).toBe(true);
    // Unequip empties the slot; the close button closes the drawer.
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Unequip' })[0].props.onPress());
    expect(useGameStore.getState().profile!.roster.heroes[0].equipment.weapon).toBeNull();
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Close' })[0].props.onPress());
  });

  it('kicks a hero out of the guild from their sheet, only after the confirm', () => {
    act(() => {
      useGameStore.setState({ profile, run: null, entered: true });
    });
    mockRouteParams = { id: profile.roster.heroes[0].id };
    const hero = profile.roster.heroes[0];
    const tree = render(<HeroSheet />);
    act(() => tree.root.findAllByProps({ accessibilityLabel: `Kick ${hero.name} from the guild` })[0].props.onPress());
    expect(textOf(tree)).toContain('leave the guild for good');
    // Keep changes nothing.
    act(() => tree.root.findAllByProps({ title: 'Keep' })[0].props.onPress());
    expect(useGameStore.getState().profile!.roster.heroes).toHaveLength(profile.roster.heroes.length);
    // Kick removes the hero from the roster and the squad, and goes back.
    act(() => tree.root.findAllByProps({ accessibilityLabel: `Kick ${hero.name} from the guild` })[0].props.onPress());
    act(() => tree.root.findAllByProps({ accessibilityLabel: `Kick ${hero.name}` })[0].props.onPress());
    const after = useGameStore.getState().profile!;
    expect(after.roster.heroes.map((h) => h.id)).not.toContain(hero.id);
    expect(after.squad.map((s) => s.heroId)).not.toContain(hero.id);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('shows the guild inventory as a grid, with a tooltip per item, and equips from the tooltip', () => {
    const banked = {
      ...profile,
      lockpicks: 2,
      consumables: { firebomb: 1 },
      roster: { ...profile.roster, gear: [...profile.roster.gear, offer[1].gear[0]] },
    };
    act(() => {
      useGameStore.setState({ profile: banked, run: null });
    });
    const tree = render(<Inventory />);
    // The grid shows the pieces, the consumable and the lockpicks.
    expect(tree.root.findAllByProps({ accessibilityLabel: gearName(offer[1].gear[0]) }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Firebomb' }).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Lockpick' }).length).toBeGreaterThan(0);
    const filled = 1 + 2; // the one piece nobody wears + Firebomb + lockpick
    // Empty cells pad the grid out to whole rows of 6, three rows at least.
    const total = Math.max(3 * 6, Math.ceil(filled / 6) * 6);
    const empty = tree.root.findAll((node) => typeof node.type === 'string' && node.props.accessibilityLabel === 'Empty cell').length;
    expect(empty).toBe(total - filled);
    // Tapping the consumable opens its tooltip with its usage.
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Firebomb' })[0].props.onPress());
    expect(textOf(tree)).toContain('Fire damage to every enemy.');
    act(() => tree.root.findAllByProps({ title: 'Close' })[0].props.onPress());
    // Tapping the spare piece opens its tooltip with its stats, then equip it to a hero.
    act(() => tree.root.findAllByProps({ accessibilityLabel: gearName(offer[1].gear[0]) })[0].props.onPress());
    const tipText = textOf(tree);
    expect(tipText).toContain('weapon');
    const equip = tree.root.findAllByProps({ accessibilityLabel: `Equip ${gearName(offer[1].gear[0])}` })[0];
    act(() => equip.props.onPress());
    const hero = profile.roster.heroes[1];
    const give = tree.root.findAllByProps({ accessibilityLabel: `Equip on ${hero.name}` })[0];
    act(() => give.props.onPress());
    expect(useGameStore.getState().profile!.roster.heroes[1].equipment.weapon).toBe(offer[1].gear[0].uid);
    // Worn, it leaves the inventory: a piece is worn or in the inventory, never both.
    expect(tree.root.findAllByProps({ accessibilityLabel: gearName(offer[1].gear[0]) })).toHaveLength(0);
  });

  it('shows the store between runs and buys a stocked consumable with banked gold', () => {
    act(() => {
      // The shop opens with Marrow's rescue (act-one-part-3 §5), not the bridge.
      useGameStore.setState({ profile: { ...profile, gold: 40, story: { ...profile.story, flags: { ...profile.story.flags, marrowRescued: true } } }, run: null });
    });
    const tree = render(<Shop />);
    expect(textOf(tree)).toContain('40 gold');
    expect(textOf(tree)).toContain('New stock in 15 rooms');
    // The stock is a grid; tapping the potion cell opens its tooltip with the Buy button.
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Minor healing potion' })[0].props.onPress());
    expect(textOf(tree)).toContain('Heals 30% of max HP.');
    const buy = tree.root.findAllByProps({ accessibilityLabel: 'Buy Minor healing potion' })[0];
    act(() => buy.props.onPress());
    const after = useGameStore.getState().profile!;
    expect(after.gold).toBe(40 - 15);
    expect(after.consumables.healingPotion).toBe(1);
    expect(after.shop.stock.healingPotion).toBe(2);
  });

  it('shows a loot room’s finds and a finished run’s summary', () => {
    const run = fresh();
    act(() => {
      useGameStore.setState({ profile, run: { ...run, pending: { kind: 'loot', roomId: run.map.start, finds: [{ kind: 'gold', amount: 12 }] } } });
    });
    expect(textOf(render(<RoomChoice />))).toContain('12 gold');
    act(() => screen!.unmount());
    act(() => {
      useGameStore.setState({ run: { ...run, status: 'left', loot: { ...run.loot, gold: 12 } } });
    });
    expect(textOf(render(<RunSummary />))).toContain('12 gold');
  });

  it('reveals each find with a burst on its socket, a coin spinning in a gold one, and a chest bursting open in a loot room', () => {
    const run = fresh();
    const lootRoom = Object.keys(run.map.rooms).find((id) => run.map.rooms[id].type === 'loot')!;
    act(() => {
      useGameStore.setState({ profile, run: { ...run, pending: { kind: 'loot', roomId: lootRoom, finds: [{ kind: 'gold', amount: 12 }, { kind: 'xp', amount: 3 }] } } });
    });
    const tree = render(<RoomChoice />);
    const playing = () => tree.root.findAllByType(PixelFx).map((n) => n.props.name);
    expect(playing()).toEqual(expect.arrayContaining(['sunburst', 'coin-spin', 'chest-open']));
    act(() => jest.advanceTimersByTime(300));
    expect(playing().filter((name) => name === 'collect-burst')).toHaveLength(2);
    // The one-shots go once played; the loops stay.
    act(() => jest.advanceTimersByTime(6000));
    expect(playing().sort()).toEqual(['coin-spin', 'sunburst']);
  });

  it('celebrates a won run, and banks the loot once a burst of brass has played on the button', () => {
    act(() => {
      useGameStore.setState({ profile, run: { ...fresh(), status: 'won' } });
    });
    const tree = render(<RunSummary />);
    expect(tree.root.findAllByType(PixelFx).map((n) => n.props.name)).toContain('confetti');
    act(() => tree.root.findAllByProps({ title: 'Bank the loot' })[0].props.onPress());
    expect(tree.root.findAllByType(PixelFx).map((n) => n.props.name)).toContain('collect-burst');
    expect(useGameStore.getState().run).not.toBeNull();
    act(() => jest.advanceTimersByTime(600));
    expect(useGameStore.getState().run).toBeNull();
  });

  it('with motion reduced, plays no one-shot on the loot screens and banks at once', () => {
    mockReduceMotion = true;
    try {
      const run = fresh();
      const lootRoom = Object.keys(run.map.rooms).find((id) => run.map.rooms[id].type === 'loot')!;
      act(() => {
        useGameStore.setState({ profile, run: { ...run, pending: { kind: 'loot', roomId: lootRoom, finds: [{ kind: 'gold', amount: 12 }] } } });
      });
      const room = render(<RoomChoice />);
      act(() => jest.advanceTimersByTime(300));
      expect(room.root.findAllByType(PixelFx).map((n) => n.props.name).sort()).toEqual(['coin-spin', 'sunburst']);
      act(() => room.unmount());
      act(() => {
        useGameStore.setState({ run: { ...run, status: 'won' } });
      });
      const summary = render(<RunSummary />);
      act(() => summary.root.findAllByProps({ title: 'Bank the loot' })[0].props.onPress());
      expect(useGameStore.getState().run).toBeNull();
    } finally {
      mockReduceMotion = false;
    }
  });

  it('lists a Steal’s haul among a won fight’s finds, marked as stolen', () => {
    const run = inFight();
    const roomId = run.pending!.kind === 'fight' ? run.pending!.roomId : '';
    act(() => {
      useGameStore.setState({ profile, run: { ...run, pending: { kind: 'loot', roomId, finds: [{ kind: 'gold', amount: 7 }], stolen: [{ kind: 'consumable', itemId: 'firebomb' }] } } });
    });
    const text = textOf(render(<RoomChoice />));
    for (const shown of ['7 gold', 'Firebomb', 'Stolen']) expect(text).toContain(shown);
  });

  it('shows a won fight’s finds, gear and all, then goes back to the map', () => {
    const run = inFight();
    const roomId = run.pending!.kind === 'fight' ? run.pending!.roomId : '';
    const piece = profile.roster.gear[0];
    const finds = [{ kind: 'gold', amount: 7 }, { kind: 'xp', amount: 12 }, { kind: 'gear', piece }, { kind: 'consumable', itemId: 'firebomb' }] as const;
    act(() => {
      useGameStore.setState({ profile, run: { ...run, pending: { kind: 'loot', roomId, finds: [...finds] } } });
    });
    const tree = render(<RoomChoice />);
    for (const text of ['Victory', '7 gold', '12 XP', gearName(piece), 'Firebomb']) expect(textOf(tree)).toContain(text);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Back to the map' })[0].props.onPress());
    expect(useGameStore.getState().run!.pending).toBeNull();
  });

  it('before Odda the tavern is boarded up; after, washing up is offered only while a hero is wounded and the guild is broke', () => {
    const odda = { ...profile, story: { ...profile.story, flags: { ...profile.story.flags, oddaRescued: true } } };
    // Before Odda: the inn's panel is boarded up.
    act(() => {
      useGameStore.setState({ profile: freshProfile, run: null, entered: true });
    });
    let tree = render(<Home />);
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).toContain('Boarded up');
    act(() => tree.unmount());
    // After Odda, a wounded hero with an empty purse: the kitchen offer stands.
    const hurt = { ...odda, wounds: { [profile.roster.heroes[0].id]: 5 }, squad: [], gold: 0 };
    act(() => {
      useGameStore.setState({ profile: hurt, run: null, entered: true });
    });
    tree = render(<Home />);
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).toContain('Help in the kitchen');
    expect(textOf(tree)).toContain('Odda’s care');
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Wash up' })[0].props.onPress());
    expect(mockRouter.push).toHaveBeenCalledWith('/dishes');
    act(() => tree.unmount());
    // Nobody wounded: no offer.
    act(() => {
      useGameStore.setState({ profile: odda, run: null, entered: true });
    });
    tree = render(<Home />);
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).not.toContain('Help in the kitchen');
  });

  it('starts the first run from the inn while its cellar waits; after it, points once at Dungeons for the trail', () => {
    const escaped = { ...freshProfile, story: { ...freshProfile.story, flags: { ...freshProfile.story.flags, escaped: true } } };
    act(() => {
      useGameStore.setState({ profile: escaped, run: null, entered: true });
    });
    let tree = render(<Home />);
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    // The overview sends the player to the inn, which glints until opened.
    expect(textOf(tree)).toContain('tap it above to explore the cellar');
    expect(tree.root.findAllByType(PixelFx).some((n) => n.props.mode === 'loop')).toBe(true);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(textOf(tree)).toContain('Boarded up');
    expect(tree.root.findAllByType(PixelFx).some((n) => n.props.mode === 'loop')).toBe(false);
    act(() => tree.root.findAllByProps({ title: 'Explore the cellar' })[0].props.onPress());
    expect(mockRouter.navigate).toHaveBeenCalledWith({ pathname: '/squad', params: { location: 'tavernCellar' } });
    // The cellar stays on the Dungeons list too.
    const dungeons = () => tree.root.find((n) => n.props.testID === 'hall-nav').findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Dungeons')[0];
    act(() => dungeons().props.onPress());
    expect(textOf(tree)).toContain('The Ransacked Cellar');
    expect(tree.root.findAllByProps({ testID: 'dungeons-hint' })).toHaveLength(0);
    act(() => tree.unmount());

    // Cellar cleared and its cards seen: the pointer shows, Dungeons glints, and tapping Dungeons dismisses it for good.
    const cleared = { ...escaped, story: { ...escaped.story, seenCards: ['intro-4', 'cellar-1', 'intro-5', 'intro-6'], flags: { ...escaped.story.flags, cellarCleared: true } } };
    act(() => {
      useGameStore.setState({ profile: cleared, run: null, entered: true });
    });
    tree = render(<Home />);
    expect(tree.root.findAllByProps({ testID: 'dungeons-hint' }).length).toBeGreaterThan(0);
    expect(textOf(tree)).toContain('Open Dungeons to follow them');
    expect(tree.root.findAllByProps({ testID: 'nav-point-setOut' }).length).toBeGreaterThan(0);
    // The inn no longer offers the cellar.
    act(() => {
      for (const node of tree.root.findAll((n) => typeof n.props.onLayout === 'function')) {
        node.props.onLayout({ nativeEvent: { layout: { width: 390, height: 844 } } });
      }
    });
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'The Sleeping Boar, tavern' })[0].props.onPress());
    expect(tree.root.findAllByProps({ title: 'Explore the cellar' })).toHaveLength(0);
    act(() => dungeons().props.onPress());
    expect(textOf(tree)).toContain('The Goblin Trail');
    expect(tree.root.findAllByProps({ testID: 'dungeons-hint' })).toHaveLength(0);
    expect(useGameStore.getState().profile!.story.seenCards).toContain('hint-dungeons');
    act(() => tree.unmount());
    tree = render(<Home />);
    expect(tree.root.findAllByProps({ testID: 'dungeons-hint' })).toHaveLength(0);
  });

  /** The plate's node, by its accessibility label ("Plate 2 of 5, 63% clean"). */
  const plateNode = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && /^Plate \d+ of \d+, \d+% clean$/.test(n.props.accessibilityLabel))[0];

  it('washing up all five plates clears the heroes’ wounds and refills the squad', () => {
    const hurt = { ...profile, wounds: Object.fromEntries(profile.roster.heroes.map((h) => [h.id, 5])), squad: [] };
    act(() => {
      useGameStore.setState({ profile: hurt, run: null, offer: null, entered: true });
    });
    const tree = render(<Dishes />);
    for (let i = 0; i < 500 && plateNode(tree); i++) {
      act(() => plateNode(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'Scrub' } }));
      act(() => jest.advanceTimersByTime(500));
    }
    const after = useGameStore.getState().profile!;
    expect(after.wounds).toEqual({});
    expect(after.squad).toHaveLength(3);
    expect(textOf(tree)).toContain('patches up your heroes');
  });

  it('splashes rinse water over a plate as it comes clean', () => {
    const hurt = { ...profile, wounds: { [profile.roster.heroes[0].id]: 5 }, squad: [] };
    act(() => {
      useGameStore.setState({ profile: hurt, run: null, offer: null, entered: true });
    });
    const tree = render(<Dishes />);
    const splashed = () => tree.root.findAllByType(PixelFx).some((n) => n.props.name === 'water-hit');
    for (let i = 0; i < 100 && !splashed(); i++) act(() => plateNode(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'Scrub' } }));
    expect(splashed()).toBe(true);
  });

  it('leaving the kitchen midway heals nobody and keeps the wounds', () => {
    const hurt = { ...profile, wounds: { [profile.roster.heroes[0].id]: 5 }, squad: [] };
    act(() => {
      useGameStore.setState({ profile: hurt, run: null, offer: null, entered: true });
    });
    const tree = render(<Dishes />);
    act(() => plateNode(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'Scrub' } }));
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Leave the kitchen' })[0].props.onPress());
    expect(mockRouter.back).toHaveBeenCalled();
    expect(useGameStore.getState().profile!.wounds).toEqual(hurt.wounds);
  });
});

describe('family tags in view', () => {
  it('previews on the hero sheet what a picked piece does to the squad’s family levels, and tags the bag’s cells', () => {
    const extra = offer[1].gear[0];
    const banked = { ...profile, roster: { ...profile.roster, gear: [...profile.roster.gear, extra] } };
    act(() => {
      useGameStore.setState({ profile: banked, run: null });
    });
    const hero = banked.roster.heroes[0];
    mockRouteParams = { id: hero.id };
    const tree = render(<HeroSheet />);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Weapon slot' })[0].props.onPress());
    // The bag's gear cells carry their family icons.
    expect(tree.root.findAllByProps({ testID: 'cell-tags' }).length).toBeGreaterThan(0);
    act(() => tree.root.findAllByProps({ accessibilityLabel: gearName(extra) })[0].props.onPress());
    const { heroIds } = previewHeroIds(banked.squad, hero.id);
    const after = equipFromBag(banked, hero.id, 'weapon', { kind: 'gear', uid: extra.uid });
    const changes = equipFamilyChanges(banked.roster, after.roster, heroIds);
    // The recruit's weapon carries other tags than the worn one, so some families move.
    expect(changes.length).toBeGreaterThan(0);
    const shown = tree.root.findAllByProps({ testID: 'family-changes' });
    expect(shown.length).toBeGreaterThan(0);
    for (const change of changes) expect(shown[0].findAll((n) => n.props.accessibilityLabel === changeLabel(change)).length).toBeGreaterThan(0);
  });

  it('shows a squad family as its icon and a count against the next level, its name only on tap', () => {
    act(() => {
      useGameStore.setState({ profile, run: null });
    });
    const tree = render(<Squad />);
    const counts = partyFamilies(profile.roster, profile.squad.map((s) => s.heroId));
    const strip = tree.root.findByProps({ testID: 'squad-bonuses' });
    const words = (node: typeof strip) => node.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
    expect(Object.keys(counts).length).toBeGreaterThan(0);
    for (const [family, count] of Object.entries(counts) as [FamilyId, number][]) {
      const chip = strip.findAll((n) => n.props.accessibilityLabel?.startsWith(`${familyById[family].name}:`))[0];
      expect(words(chip)).toContain(`${count}/${familyMeter(count).target}`);
      expect(words(chip)).not.toContain(familyById[family].name);
    }
  });

  it('shows a recruit’s family tags on their row and in their details', () => {
    const recruit = startingOffer('tavern-tags')[0];
    const withOffer = { ...profile, gold: 500, tavern: { offer: [recruit], hired: [false] }, story: { ...profile.story, flags: { ...profile.story.flags, kitchenOpen: true } } };
    act(() => {
      useGameStore.setState({ profile: withOffer, run: null, entered: true });
    });
    const tree = render(<TavernPanel onClose={() => {}} />);
    const tags = Object.entries(heroFamilyTags({ gear: recruit.gear }, recruit.hero)) as [FamilyId, number][];
    for (const [family, count] of tags) {
      expect(tree.root.findAllByProps({ accessibilityLabel: `${familyById[family].name} tag ×${count}` }).length).toBeGreaterThan(0);
    }
    act(() => tree.root.findAllByProps({ accessibilityLabel: `${recruit.hero.name}: details` })[0].props.onPress());
    const details = tree.root.findAllByProps({ testID: 'details-family-tags' });
    expect(details.length).toBeGreaterThan(0);
    const detailsText = JSON.stringify(tree.toJSON());
    for (const [family] of tags) expect(detailsText).toContain(familyById[family].name);
  });

  it('lists a piece’s family tags in the inventory tooltip, with the level change per hero it could go to', () => {
    const extra = offer[1].gear[0];
    const banked = { ...profile, roster: { ...profile.roster, gear: [...profile.roster.gear, extra] } };
    act(() => {
      useGameStore.setState({ profile: banked, run: null });
    });
    const tree = render(<Inventory />);
    act(() => tree.root.findAllByProps({ accessibilityLabel: gearName(extra) })[0].props.onPress());
    const item = itemById[extra.itemId] as GearDef;
    if (gearFamilyTags(item).length > 0) expect(tree.root.findAllByProps({ testID: 'gear-family-tags' }).length).toBeGreaterThan(0);
    act(() => tree.root.findAllByProps({ accessibilityLabel: `Equip ${gearName(extra)}` })[0].props.onPress());
    expect(textOf(tree)).toContain('Hand it to:');
  });
});
