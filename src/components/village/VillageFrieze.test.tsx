import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { villageFx } from '@/content/fx';

import { PixelFx } from '../fx/PixelFx';
import { VillageFrieze } from './VillageFrieze';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduceMotion };
});
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual('react').useEffect(cb, []),
}));

let tree: ReactTestRenderer | null = null;
const render = (tier: 0 | 1 | 2) => {
  act(() => {
    tree = create(<VillageFrieze tier={tier} open={null} onSelect={() => {}} />);
  });
  return tree!;
};
const playing = (t: ReactTestRenderer) => t.root.findAllByType(PixelFx).map((n) => n.props.name);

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
    act(() => t.update(<VillageFrieze tier={1} open={null} onSelect={() => {}} />));
    expect(playing(t)).toEqual(expect.arrayContaining([villageFx.renovate.dust, villageFx.renovate.burst]));
  });

  test('with motion reduced, nothing flies and a renovation plays no effect', () => {
    mockReduceMotion = true;
    const t = render(0);
    act(() => jest.advanceTimersByTime(villageFx.waitSeconds[1] * 1000));
    act(() => t.update(<VillageFrieze tier={1} open={null} onSelect={() => {}} />));
    expect(playing(t)).toEqual([]);
  });
});
