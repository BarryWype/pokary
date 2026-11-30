// A short brass glint for a bottom-nav tab as it becomes selected: a bright head runs along the tab's gold bar
// with a cooling tail, and ends in a small four-point twinkle. Written for Pocket Mercenaries in pixelfx's format
// (https://github.com/patch-gg/pixelfx, MIT); baked by scripts/fx/bake.mjs as the effect `local/ui/brass-glint`.
import { fit, sparkle } from 'pixelfx';

export const meta = {
  name: 'Brass glint',
  desc: "A bright head runs left to right along a tab's gold bar with a cooling tail, then a small four-point twinkle flares and closes at its end.",
  tags: ['ui', 'glint', 'shine', 'one-shot'],
  size: [64, 20],
  origin: [32, 10],
  duration: 0.42,
  loop: false,
  fps: 30,
  bg: 'dark',
  options: { palette: ['#4a3520', '#8a6a3f', '#b58f5a', '#dab16a', '#e5c58b'], seed: 1 },
};

/** How long the head takes to run the bar; the twinkle opens as it arrives. */
const RUN = 0.28;
/** The bar's half-length, in px either side of the anchor. */
const HALF = 26;
const TAIL = 9;

export function draw(p, t, o) {
  if (t >= meta.duration) return;
  const C = fit(o.palette, 5);
  if (t < RUN) {
    const head = -HALF + 2 * HALF * (t / RUN);
    for (let i = 0; i < TAIL; i++) p.px(head - i, 0, i < 2 ? C[4] : i < 5 ? C[3] : C[2]);
    p.px(head, -1, C[3]);
    p.px(head, 1, C[3]);
    p.glow(head, 0, 5, C[3], 0.25);
  }
  const s = (t - RUN * 0.85) / (meta.duration - RUN * 0.85);
  if (s > 0 && s < 1) {
    const arm = Math.round(4 * Math.sin(Math.PI * s));
    if (arm > 0) sparkle(p, HALF, 0, arm, C[4], C[2], 0.4);
  }
}
