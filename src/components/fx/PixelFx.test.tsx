import { Image, Pressable } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PixelFx } from './PixelFx';
import { useFxQueue } from './useFxQueue';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: () => mockReduceMotion };
});

let tree: ReactTestRenderer | null = null;
const render = (element: React.ReactElement) => {
  act(() => {
    tree = create(element);
  });
  return tree!;
};
const sheets = (t: ReactTestRenderer) => t.root.findAll((n) => n.type === Image || (n.props.source !== undefined && typeof n.type !== 'string'));

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion = false;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

describe('PixelFx', () => {
  test('mounts its sheet in a frame-sized window placed by its pivot', () => {
    const t = render(<PixelFx name="hit-spark" style={{ left: 40, top: 30 }} />);
    expect(sheets(t).length).toBeGreaterThan(0);
    expect(JSON.stringify(t.toJSON())).toContain('"left":40');
  });

  test('a one-shot calls onDone when it ends', () => {
    const onDone = jest.fn();
    render(<PixelFx name="hit-spark" onDone={onDone} />);
    act(() => jest.advanceTimersByTime(2000));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  test('with motion reduced, a one-shot draws nothing and ends at once', () => {
    mockReduceMotion = true;
    const onDone = jest.fn();
    const t = render(<PixelFx name="hit-spark" onDone={onDone} />);
    expect(t.toJSON()).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  test('with motion reduced, a loop holds its still frame', () => {
    mockReduceMotion = true;
    const t = render(<PixelFx name="hit-spark" mode="loop" />);
    expect(t.toJSON()).not.toBeNull();
    expect(sheets(t).length).toBe(1);
  });
});

function Harness({ onQueue }: { onQueue: (q: ReturnType<typeof useFxQueue>) => void }) {
  const q = useFxQueue();
  onQueue(q);
  return (
    <>
      <Pressable testID="a" onPress={() => q.play('e0', 'hit-spark')} />
      {q.fxAt('e0')}
    </>
  );
}

describe('useFxQueue', () => {
  test('one effect per anchor, the newest wins, dropped when it ends', () => {
    let q!: ReturnType<typeof useFxQueue>;
    render(<Harness onQueue={(next) => (q = next)} />);
    act(() => q.play('e0', 'hit-spark'));
    const first = q.playing.e0.id;
    act(() => q.play('e0', 'hit-spark'));
    expect(q.playing.e0.id).not.toBe(first);
    expect(Object.keys(q.playing)).toEqual(['e0']);
    act(() => jest.advanceTimersByTime(2000));
    expect(q.playing.e0).toBeUndefined();
  });

  test('plays nothing when motion is reduced', () => {
    mockReduceMotion = true;
    let q!: ReturnType<typeof useFxQueue>;
    render(<Harness onQueue={(next) => (q = next)} />);
    act(() => q.play('e0', 'hit-spark'));
    expect(q.playing).toEqual({});
  });
});
