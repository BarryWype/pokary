import { readFileSync } from 'node:fs';
import * as path from 'node:path';

import { specialRows, type SpecialRow } from './specials.data';

// The drift test: src/content/specials.csv and the generated specials.data.ts must
// agree, so a CSV edit without `npm run content` fails the tests.

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const cols = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false;
        } else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    return Object.fromEntries(cols.map((c, i) => [c, cells[i]]));
  });
}

describe('specials.csv matches specials.data.ts (run `npm run content` after editing the CSV)', () => {
  const csv = parseCsv(readFileSync(path.join(__dirname, 'specials.csv'), 'utf8'));
  it('holds one row per special, with the same numbers', () => {
    expect(csv.map((r) => r.id).sort()).toEqual(Object.keys(specialRows).sort());
    for (const row of csv) {
      const data = specialRows[row.id as SpecialRow['id']];
      expect(data).toBeDefined();
      const num = (v: string) => (v === '' ? undefined : Number(v));
      expect(data.name).toBe(row.name);
      expect(data.uses).toBe(row.uses);
      expect(data.readyS).toBe(num(row.ready_s));
      expect(data.cooldownS).toBe(num(row.cooldown_s));
      expect(data.amount).toBe(num(row.amount));
      expect(data.hits).toBe(num(row.hits));
      expect(data.durationS).toBe(num(row.duration_s));
      expect(data.chance).toBe(num(row.chance));
      expect(data.notes ?? undefined).toBe(row.notes === '' ? undefined : row.notes);
    }
  });
});
