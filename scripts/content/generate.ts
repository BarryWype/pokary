// Reads src/content/specials.csv and writes src/content/specials.data.ts (a typed
// record by SpecialId) plus doc/design/specials-report.csv. Run with `npm run content`.
// Fails loudly on an unknown or missing id, a bad number, a non-whole round count,
// or a column the effect kind doesn't take.
import { readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

const root = process.cwd();
const CSV = path.join(root, 'src/content/specials.csv');
const OUT = path.join(root, 'src/content/specials.data.ts');
const REPORT = path.join(root, 'doc/design/specials-report.csv');

/** The catalogue's ids and each one's effect kind, for column validation. */
const EFFECT_KIND: Record<string, string> = {
  cleave: 'allEnemies',
  elementalBlast: 'allEnemies',
  aimedStrike: 'sureCrit',
  flurry: 'multiHit',
  onslaught: 'chainHits',
  poison: 'damageOverTime',
  smite: 'strike',
  execute: 'strike',
  focus: 'nextAttack',
  doubleOrNothing: 'strike',
  meteor: 'strike',
  summon: 'ally',
  turret: 'ally',
  adrenaline: 'actNow',
  riposte: 'counter',
  stagger: 'skipTurn',
  entangle: 'skipTurn',
  dirtyTrick: 'skipTurn',
  deepFreeze: 'skipTurn',
  tremor: 'knockback',
  banish: 'removeEnemy',
  parley: 'removeEnemy',
  taunt: 'taunt',
  distraction: 'shieldWeakest',
  ward: 'absorb',
  manaShield: 'absorb',
  vanish: 'dodge',
  mend: 'heal',
  regrowth: 'healOverTime',
  secondWind: 'heal',
  sanctuary: 'healOverTime',
  blessedStrikes: 'lifesteal',
  patchUp: 'heal',
  feast: 'heal',
  rally: 'partyDamage',
  bulwark: 'partyDamageTaken',
  evasion: 'partyDodge',
  hex: 'weaken',
  cripple: 'slow',
  steal: 'steal',
};

/** Which CSV columns each effect kind takes; the rest must be blank. */
const COLUMNS_OF: Record<string, Set<string>> = {
  allEnemies: new Set(['amount']),
  sureCrit: new Set(),
  multiHit: new Set(['amount', 'hits']),
  chainHits: new Set(['amount', 'hits', 'chance']),
  damageOverTime: new Set(['amount', 'duration_s']),
  strike: new Set(['amount', 'chance']),
  nextAttack: new Set(['amount']),
  counter: new Set(['amount', 'hits']),
  skipTurn: new Set(['chance']),
  knockback: new Set(['amount', 'chance']),
  removeEnemy: new Set(['chance']),
  taunt: new Set(['amount', 'duration_s']),
  shieldWeakest: new Set(['duration_s']),
  absorb: new Set(['hits']),
  dodge: new Set(['amount', 'duration_s']),
  heal: new Set(['amount']),
  healOverTime: new Set(['amount', 'duration_s']),
  lifesteal: new Set(['amount', 'duration_s']),
  partyDamage: new Set(['amount', 'duration_s']),
  partyDamageTaken: new Set(['amount', 'duration_s']),
  partyDodge: new Set(['amount', 'duration_s']),
  weaken: new Set(['amount', 'duration_s']),
  slow: new Set(['amount', 'duration_s']),
  ally: new Set(['amount', 'duration_s']),
  actNow: new Set(),
  steal: new Set(['amount']),
};

const fail = (msg: string): never => {
  console.error(`specials.csv: ${msg}`);
  process.exit(1);
};

const NUM = (v: string, what: string, row: string) => {
  if (v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(`row "${row}": ${what} is not a number ("${v}")`);
  return n;
};

const text = readFileSync(CSV, 'utf8');
const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
const header = lines[0].split(',');
const COLS = ['id', 'name', 'uses', 'ready_s', 'cooldown_s', 'amount', 'hits', 'duration_s', 'chance', 'notes'];
if (header.join(',') !== COLS.join(',')) fail(`header must be ${COLS.join(',')}`);

type Row = Record<string, string> & { id: string };
const rows: Row[] = lines.slice(1).map((line) => {
  // Plain CSV: quotes only around text with commas.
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
  if (cells.length !== COLS.length) fail(`row has ${cells.length} cells, expected ${COLS.length}: "${line}"`);
  return Object.fromEntries(COLS.map((c, i) => [c, cells[i]])) as Row;
});

const seen = new Set<string>();
const out: Record<string, unknown> = {};
for (const row of rows) {
  const id = row.id;
  if (!id) fail('a row has no id');
  if (seen.has(id)) fail(`duplicate id "${id}"`);
  seen.add(id);
  const kind = EFFECT_KIND[id];
  if (!kind) fail(`unknown id "${id}"`);
  const uses = row.uses;
  if (uses !== 'cooldown' && uses !== 'perExpedition' && uses !== 'afterFight') fail(`row "${id}": bad uses "${uses}"`);
  const readyS = NUM(row.ready_s, 'ready_s', id);
  const cooldownS = NUM(row.cooldown_s, 'cooldown_s', id);
  const amount = NUM(row.amount, 'amount', id);
  const hits = NUM(row.hits, 'hits', id);
  const durationS = NUM(row.duration_s, 'duration_s', id);
  const chance = NUM(row.chance, 'chance', id);
  if (uses === 'cooldown') {
    if (cooldownS === undefined || cooldownS <= 0) fail(`row "${id}": cooldown uses need a positive cooldown_s`);
    if (readyS !== undefined && readyS < 0) fail(`row "${id}": ready_s must be >= 0`);
  } else if (readyS !== undefined || cooldownS !== undefined) fail(`row "${id}": only cooldown uses take ready_s/cooldown_s`);
  if (durationS !== undefined && durationS % 4 !== 0) fail(`row "${id}": duration_s ${durationS} is not a whole number of 4 s rounds`);
  if (hits !== undefined && !Number.isInteger(hits)) fail(`row "${id}": hits must be whole`);
  const allowed = COLUMNS_OF[kind];
  for (const col of ['amount', 'hits', 'duration_s', 'chance']) {
    if (!allowed.has(col) && NUM(row[col], col, id) !== undefined) fail(`row "${id}": effect ${kind} doesn't take ${col}`);
  }
  out[id] = {
    id, name: row.name, uses,
    ...(readyS !== undefined ? { readyS } : {}),
    ...(cooldownS !== undefined ? { cooldownS } : {}),
    ...(amount !== undefined ? { amount } : {}),
    ...(hits !== undefined ? { hits } : {}),
    ...(durationS !== undefined ? { durationS } : {}),
    ...(chance !== undefined ? { chance } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
  };
}
for (const id of Object.keys(EFFECT_KIND)) if (!seen.has(id)) fail(`missing id "${id}"`);

const ids = Object.keys(EFFECT_KIND);
const body = ids
  .map((id) => {
    const r = out[id] as Record<string, unknown>;
    const fields = Object.entries(r)
      .filter(([k]) => k !== 'id' && k !== 'name' && k !== 'notes')
      .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
      .join(', ');
    return `  ${id}: { id: '${id}', name: ${JSON.stringify(r.name)}, ${fields}${r.notes ? `, notes: ${JSON.stringify(r.notes)}` : ''} },`;
  })
  .join('\n');
const data = `// Generated by \`npm run content\` from src/content/specials.csv — don't edit by hand.
import type { SpecialId } from '@/game/types';

export type SpecialRow = {
  id: SpecialId;
  name: string;
  uses: 'cooldown' | 'perExpedition' | 'afterFight';
  readyS?: number;
  cooldownS?: number;
  amount?: number;
  hits?: number;
  durationS?: number;
  chance?: number;
  notes?: string;
};

export const specialRows: Record<SpecialId, SpecialRow> = {
${body}
};
`;
writeFileSync(OUT, data);

// The report: the CSV's columns plus the computed ones (rounds, casts per 60 s fight).
const reportHeader = [...COLS, 'rounds', 'casts_per_60s'];
const reportLines = [reportHeader.join(',')];
for (const row of rows) {
  const rounds = row.duration_s === '' ? '' : String(Number(row.duration_s) / 4);
  const ready = Number(row.ready_s || 0);
  const cd = Number(row.cooldown_s || 0);
  const casts = row.uses === 'cooldown' && cd > 0 ? (60 / (ready + cd)).toFixed(2) : '';
  const cells = [...COLS.map((c) => row[c]), rounds, casts].map((c) => (c.includes(',') ? `"${c}"` : c));
  reportLines.push(cells.join(','));
}
writeFileSync(REPORT, reportLines.join('\n') + '\n');

console.log(`wrote ${path.relative(root, OUT)} (${ids.length} specials) and ${path.relative(root, REPORT)}`);
