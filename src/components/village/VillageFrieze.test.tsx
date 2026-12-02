import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Image } from 'react-native';

import { actOneFx, villageFx, workshopFx } from '@/content/fx';
import { villageArt, villageLabels, type ShopStage } from '@/content/village';

import { PixelFx } from '../fx/PixelFx';
import { VillageFrieze, type WorkshopView } from './VillageFrieze';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduceMotion };
});
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual('react').useEffect(cb, []),
}));

const NO_WORKSHOP: WorkshopView = { state: 'none', done: 0, needed: 15 };

let tree: ReactTestRenderer | null = null;
const render = (tier: 0 | 1 | 2, workshop: WorkshopView = NO_WORKSHOP, shopStage: ShopStage = 'building', onSelect: (b: 'inn' | 'shop' | 'west' | 'east') => void = () => {}) => {
  act(() => {
    tree = create(<VillageFrieze tier={tier} open={null} onSelect={onSelect} workshop={workshop} shopStage={shopStage} />);
  });
  return tree!;
};
const playing = (t: ReactTestRenderer) => t.root.findAllByType(PixelFx).map((n) => n.props.name);
const sources = (t: ReactTestRenderer) => t.root.findAllByType(Image).map((n) => n.props.source);
/** The frieze's tap targets with an accessibility label (a node with both a label and an onPress). */
const targetsWithLabel = (t: ReactTestRenderer) => t.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.props.onPress === 'function').map((n) => n.props.accessibilityLabel);

beforeEach(() => {
  jest.useFakeTimers();
  // The shortest waits, so the first crossing comes after villageFx.firstWaitSeconds[0].
  jest.spyOn(Math, 'random').mockReturnValue(0);
  mockReduceMotion = false;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('VillageFrieze effects', () => {
  test('a bird or a bat crosses the sky after a wait, and is gone once across', () => {
    const t = render(0);
    expect(playing(t)).toEqual([]);
    act(() => jest.advanceTimersByTime(villageFx.firstWaitSeconds[0] * 1000 + 10));
    expect(playing(t)).toHaveLength(1);
    expect([villageFx.sky.day, villageFx.sky.night]).toContain(playing(t)[0]);
    act(() => jest.advanceTimersByTime(villageFx.flightSeconds * 1000 + 100));
    expect(playing(t)).toEqual([]);
  });

  test("the inn's renovation raises dust and a brass burst over it", () => {
    const t = render(0);
    act(() => t.update(<VillageFrieze tier={1} open={null} onSelect={() => {}} workshop={NO_WORKSHOP} />));
    expect(playing(t)).toEqual(expect.arrayContaining([villageFx.renovate.dust, villageFx.renovate.burst]));
  });

  test('the workshop starting cross-fades the rubble to the frame with dust and a burst; while it builds, a hammer spark now and then', () => {
    const t = render(0);
    act(() => t.update(<VillageFrieze tier={0} open={null} onSelect={() => {}} workshop={{ state: 'building', done: 0, needed: 15 }} />));
    expect(playing(t)).toEqual(expect.arrayContaining([workshopFx.renovate.dust, workshopFx.renovate.burst]));
    act(() => jest.advanceTimersByTime(workshopFx.hammerWaitSeconds[0] * 1000 + 10));
    expect(playing(t)).toContain(workshopFx.hammer);
  });

  test('with motion reduced, nothing flies and a renovation or a workshop swap plays no effect', () => {
    mockReduceMotion = true;
    const t = render(0);
    act(() => jest.advanceTimersByTime(villageFx.waitSeconds[1] * 1000));
    act(() => t.update(<VillageFrieze tier={1} open={null} onSelect={() => {}} workshop={NO_WORKSHOP} />));
    act(() => t.update(<VillageFrieze tier={1} open={null} onSelect={() => {}} workshop={{ state: 'built', done: 15, needed: 15 }} />));
    expect(playing(t)).toEqual([]);
  });
});

describe('the shop spot’s three stages', () => {
  test('before Marrow the empty plot stands there, with no shop hotspot, tag or flame', () => {
    const t = render(0, NO_WORKSHOP, 'plot');
    expect(sources(t)).toContain(villageArt.shop.plot);
    expect(sources(t)).not.toContain(villageArt.shop.cart.base);
    expect(sources(t)).not.toContain(villageArt.shop.building.base);
    expect(targetsWithLabel(t)).not.toContain(villageLabels.shop);
    expect(targetsWithLabel(t)).not.toContain(villageLabels.shopCart);
    expect(playing(t)).not.toContain(villageFx.cartLantern.flame);
  });

  test('Marrow’s rescue swaps the plot for his cart with dust and the one-off nav-glint', () => {
    const t = render(0, NO_WORKSHOP, 'plot');
    act(() => t.update(<VillageFrieze tier={0} open={null} onSelect={() => {}} workshop={NO_WORKSHOP} shopStage="cart" />));
    expect(sources(t)).toContain(villageArt.shop.cart.base);
    expect(playing(t)).toEqual(expect.arrayContaining([villageFx.renovate.dust, actOneFx.shopOpen]));
  });

  test('the cart stage shows the cart with its lantern, plays the flame loop, and its tap opens the shop', () => {
    const onSelect = jest.fn();
    const t = render(0, NO_WORKSHOP, 'cart', onSelect);
    expect(sources(t)).toContain(villageArt.shop.cart.base);
    expect(sources(t)).toContain(villageArt.shop.cart.lantern);
    expect(sources(t)).toContain(villageArt.shop.cart.lanternLights);
    expect(playing(t)).toContain(villageFx.cartLantern.flame);
    const cart = t.root.findAll((n) => n.props.accessibilityLabel === villageLabels.shopCart && typeof n.props.onPress === 'function')[0];
    act(() => cart.props.onPress());
    expect(onSelect).toHaveBeenCalledWith('shop');
  });

  test('from shop tier 1 the building stands again, tagged as the shop, with no flame', () => {
    const t = render(0, NO_WORKSHOP, 'building');
    expect(sources(t)).toContain(villageArt.shop.building.base);
    expect(sources(t)).toContain(villageArt.shop.building.lights);
    expect(sources(t)).not.toContain(villageArt.shop.cart.base);
    expect(playing(t)).not.toContain(villageFx.cartLantern.flame);
    expect(targetsWithLabel(t)).toContain(villageLabels.shop);
  });
});
