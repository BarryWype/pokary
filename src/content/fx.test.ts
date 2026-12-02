import { dungeonFx, fxEffects, fxPalettes, shopFx, villageFx, workshopFx } from './fx';
import { bakedFx } from './fx.generated';

/** The densest sheet ships at @3x. */
const MAX_DENSITY = 3;

describe('baked effects', () => {
  test('the table holds exactly the effects fx.ts lists: re-run `npm run fx:bake` after changing it', () => {
    expect(Object.keys(bakedFx).sort()).toEqual(fxEffects.map((e) => e.name).sort());
  });

  test.each(Object.entries(bakedFx))('%s has frames on sheets no side of which goes over 2048 px', (_, fx) => {
    expect(fx.frames).toBeGreaterThan(0);
    expect(fx.sheets.length).toBeGreaterThan(0);
    expect(fx.sheets.length * fx.perSheet).toBeGreaterThanOrEqual(fx.frames);
    for (const sheet of fx.sheets) {
      expect(sheet.source).toBeTruthy();
      expect(sheet.size[0] * MAX_DENSITY).toBeLessThanOrEqual(2048);
      expect(sheet.size[1] * MAX_DENSITY).toBeLessThanOrEqual(2048);
      expect(sheet.size[0]).toBeGreaterThanOrEqual(fx.frame[0]);
    }
    if (fx.still !== null) expect(fx.still).toBeLessThan(fx.frames);
  });

  test('every effect is drawn in a game palette', () => {
    for (const e of fxEffects) expect(fxPalettes[e.palette]).toBeDefined();
  });

  test('every name in the dungeon effect block exists in the baked table', () => {
    for (const name of Object.values(dungeonFx)) expect(bakedFx[name]).toBeDefined();
  });

  test('every name in the workshop, shop and village effect blocks exists in the baked table', () => {
    const names = [
      workshopFx.hammer,
      workshopFx.renovate.dust,
      workshopFx.renovate.burst,
      workshopFx.buildGlint,
      workshopFx.unlockGlint,
      shopFx.upgradeBurst,
      shopFx.restock,
      shopFx.unlockGlint,
      villageFx.sky.day,
      villageFx.sky.night,
      villageFx.renovate.dust,
      villageFx.renovate.burst,
      villageFx.cartLantern.flame,
    ];
    for (const name of names) expect(bakedFx[name]).toBeDefined();
  });
});
