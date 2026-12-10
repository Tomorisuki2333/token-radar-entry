// Token Radar's model, radar-3: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds every
// pre-token protocol below the watchlist floor the snapshot carries: the early rows the radar exists
// to find. A protocol is pre-token when its index entry records no token (no market cap, no
// CoinGecko id, no symbol); the snapshot's live-token protocols are kept apart and shown as the
// market's own values, never mixed into the ranked board.
//
// Implied value is anchored in the market, not in a flat guess. For each category, the model takes
// the live-token protocols that already trade in that category and reads their median market-cap /
// TVL ratio: what the market actually pays per dollar of TVL for that kind of protocol. A category
// counts as priced only when at least three of its protocols trade (MIN_CATEGORY_COMPS); with fewer,
// the whole market's median ratio applies, so one outlier can never set a category's multiple. The
// multiple is clamped to [0.05, 1.0]. Then:
//
//   base        = tvl_usd x category_multiple
//   growth      = clamp(change_7d, -60, 120) per cent
//   growthMult  = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity    = 0.7 + min(age_days, 1095) / 1095 x 0.3   (age_days unknown: 365)
//   breadth     = 1 + 0.04 x min(chains - 1, 5)
//   implied     = max(1, round(base x growthMult x maturity x breadth))
//
// TVL and the multiple say how big the business is and what its kind is worth; growth says whether
// it is gaining; age says how long it has run with no token; breadth says how many chains it reaches.
// No protocol name is ever special-cased: the same function scores every row, and the multiples are
// computed from this snapshot at run time, never typed in by hand.
//
// Revision over radar-2 (2026-12-10): a category with only three live comparables had its multiple
// set by a single middle value, so one protocol's ratio could move a whole category. radar-3 shrinks
// a thin category's median toward the whole-market median, with a prior strength of three
// comparables (MULTIPLE_PRIOR_STRENGTH): the multiple is (n x median + 3 x global) / (n + 3), so a
// three-comparable category is priced halfway between its own median and the market, a
// ten-comparable category is mostly its own median, and a thirty-comparable category is barely
// moved. The farm plan also gains a seventh step, a risk check before the position is enlarged:
// whether the protocol has a public audit or a bug bounty, and how its TVL moved over the last
// month. Nothing else in the scoring changed.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the reader can check. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_step: number;
  breadth_max_chains: number;
  min_category_comps: number;
  multiple_floor: number;
  multiple_cap: number;
  /** How many imaginary whole-market comparables steady a thin category's median (radar-3). */
  multiple_prior_strength: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_step: 0.04,
  breadth_max_chains: 5,
  min_category_comps: 3,
  multiple_floor: 0.05,
  multiple_cap: 1.0,
  multiple_prior_strength: 3,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    multiple_source: 'category' | 'global';
    comparables: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  multiple_source: 'category' | 'global';
  comparables: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's comparable multiple, for the dashboard's comparables table. */
export interface CategoryMultiple {
  category: string;
  comparables: number;
  multiple: number;
  source: 'category' | 'global';
}

/** Everything the dashboard needs: the board, the live set, the multiples and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  global_multiple: number;
  multiples: CategoryMultiple[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A thin category's median, steadied toward the whole-market median (radar-3).
 *
 * A median of three ratios is one protocol's ratio wearing a median's clothes: a single outlier
 * moves the whole category. So the priced multiple is a weighted mean of the category's own
 * median and the market's, with `prior` imaginary market comparables pulling it toward the
 * global median. With three real comparables the multiple sits halfway between the two; with
 * thirty it is barely moved. A category with fewer than MIN_CATEGORY_COMPS comparables is not
 * shrunk at all — it is priced at the global median outright, as before.
 */
export function shrinkMultiple(median: number, global: number, comparables: number, prior: number): number {
  if (comparables <= 0 || prior <= 0) return median;
  return (comparables * median + prior * global) / (comparables + prior);
}

/** The market's own multiples: one per category that trades enough, plus the whole-market median. */
export interface Multiples {
  global: number;
  byCategory: Map<string, { multiple: number; source: 'category' | 'global'; comparables: number }>;
  table: CategoryMultiple[];
}

export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): Multiples {
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const ratios = live.map((p) => p.mcap_usd! / p.tvl_usd);
  const global = ratios.length > 0 ? median(ratios) : 0.2;
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = byCat.get(key);
    if (list) list.push(p.mcap_usd! / p.tvl_usd);
    else byCat.set(key, [p.mcap_usd! / p.tvl_usd]);
  }
  const clamp = (m: number): number => Math.min(model.multiple_cap, Math.max(model.multiple_floor, m));
  const byCategory = new Map<string, { multiple: number; source: 'category' | 'global'; comparables: number }>();
  const table: CategoryMultiple[] = [];
  for (const [category, values] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    const priced = values.length >= model.min_category_comps;
    // radar-3: a priced category keeps its own median, but shrunk toward the market so a thin
    // category cannot be set by one protocol. An unpriced category is the global median outright.
    const multiple = clamp(priced ? shrinkMultiple(median(values), global, values.length, model.multiple_prior_strength) : global);
    byCategory.set(category, { multiple, source: priced ? 'category' : 'global', comparables: values.length });
    table.push({ category, comparables: values.length, multiple: round4(multiple), source: priced ? 'category' : 'global' });
  }
  return { global, byCategory, table };
}

/** The multiple one protocol's category carries, with its source and comparable count. */
export function multipleFor(p: SnapshotProtocol, multiples: Multiples): { multiple: number; source: 'category' | 'global'; comparables: number } {
  const entry = multiples.byCategory.get(p.category ?? 'Other');
  if (entry) return entry;
  return { multiple: multiples.global, source: 'global', comparables: 0 };
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: Multiples,
  model: ModelConstants,
): { implied: number; multiple: number; source: 'category' | 'global'; comparables: number; growthPct: number; growthMult: number; maturityMult: number; breadthMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  // The multiple the model prices with is the four-decimal one the board and the page both carry,
  // so the page's recompute of a row is the same number board.json carries, to the dollar.
  const priced = multipleFor(protocol, multiples);
  const multiple = round4(priced.multiple);
  const { source, comparables } = priced;
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + model.breadth_step * Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_max_chains);
  const base = protocol.tvl_usd * multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * breadthMult));
  return { implied, multiple, source, comparables, growthPct, growthMult, maturityMult, breadthMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = categoryMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every pre-token protocol below the watchlist floor, by TVL. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      category_multiple: round4(s.multiple),
      multiple_source: s.source,
      comparables: s.comparables,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      breadth_multiplier: round4(s.breadthMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** One category's playbook: what to do in it, and what to do every week to qualify.
 *
 * radar-3 replaces the two parallel if-chains (one for the entry action, one for the weekly
 * action) with one ordered table, so the two halves of a plan can never drift apart: the first
 * entry whose keywords match the protocol's category supplies both sentences. The order is the
 * old if-chain order, first match wins, and the fallback entry matches everything. `{name}`,
 * `{capital}` and `{chain}` are filled in from the protocol's own record.
 */
interface PlaybookEntry {
  keywords: string[];
  action: string;
  weekly: string;
}

const PLAYBOOK: PlaybookEntry[] = [
  {
    keywords: ['lend', 'cdp', 'collateral'],
    action: 'Supply ${capital} of USDC to {name} on {chain} and keep the position open.',
    weekly: 'Borrow a small amount against your supply and repay it the same week.',
  },
  {
    keywords: ['dex', 'yield', 'leveraged farm'],
    action: 'Provide ${capital} of liquidity to {name}\u2019s main pool on {chain} and keep the position open.',
    weekly: 'Swap a small amount through the pool or add and remove a little liquidity.',
  },
  {
    keywords: ['bridge'],
    action: 'Bridge ${capital} of USDC to {chain} through {name} and use the bridged funds in its app.',
    weekly: 'Bridge a small amount to another chain the protocol supports and back.',
  },
  {
    keywords: ['staking', 'restak'],
    action: 'Stake ${capital} of the chain\u2019s staking asset through {name} and keep the receipt.',
    weekly: 'Top up the stake by a small amount or claim and restake the rewards.',
  },
  {
    keywords: ['perpetual', 'derivative'],
    action: 'Deposit ${capital} of USDC as margin on {name} and open one small hedge.',
    weekly: 'Open and close one small hedge so the account shows trading activity.',
  },
  {
    keywords: ['prediction'],
    action: 'Fund ${capital} and place one market position on {name}.',
    weekly: 'Place one small market position each week.',
  },
  {
    keywords: ['curator', 'allocator'],
    action: 'Deposit ${capital} into a {name} vault on {chain} and keep the shares.',
    weekly: 'Deposit a small top-up into the vault or move a little between vaults.',
  },
  {
    keywords: ['stable'],
    action: 'Mint or deposit ${capital} of the stable asset through {name} on {chain}.',
    weekly: 'Make one small qualifying action, such as a deposit, a swap or a vote.',
  },
  {
    keywords: ['rwa'],
    action: 'Mint ${capital} of the protocol\u2019s yield asset on {chain} and hold it.',
    weekly: 'Mint a small amount of the yield asset or claim its yield.',
  },
  {
    keywords: ['insurance'],
    action: 'Buy ${capital} of cover from {name} on {chain} and keep the policy.',
    weekly: 'Review the cover and renew or adjust a small policy.',
  },
  {
    keywords: [],
    action: 'Deposit ${capital} of USDC into {name} on {chain} and keep the position open.',
    weekly: 'Make one small qualifying action, such as a deposit, a swap or a vote.',
  },
];

/** The playbook entry a category falls under: first keyword match wins, the last entry is the fallback. */
function playbookFor(p: SnapshotProtocol): PlaybookEntry {
  const c = (p.category ?? '').toLowerCase();
  for (const entry of PLAYBOOK) {
    if (entry.keywords.length === 0) return entry;
    if (entry.keywords.some((k) => c.includes(k))) return entry;
  }
  return PLAYBOOK[PLAYBOOK.length - 1]!;
}

/** Fill a playbook template with the protocol's own name, capital and chain. */
function fill(template: string, p: SnapshotProtocol, capital: number, chain: string): string {
  return template.replaceAll('{name}', p.name).replaceAll('{capital}', String(capital)).replaceAll('{chain}', chain);
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  return fill(playbookFor(p).action, p, capital, chain);
}

/** The category's weekly qualifying action, so the plan is not the same sentence for every row. */
function weeklyFor(p: SnapshotProtocol): string {
  return playbookFor(p).weekly;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 * The seventh step (radar-3) is a risk check before the position is enlarged: an unaudited protocol
 * with no bug bounty and a falling TVL is farmed small, or not at all.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const risk = riskNote(p);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week: ${weeklyFor(p)}`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: risk,
      cost: 'no fee to check',
      time: '15 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The risk check for a protocol, from its own record: a young protocol, or one whose TVL fell
 * over the last week, is farmed small until it has shown it can hold its TVL. */
function riskNote(p: SnapshotProtocol): string {
  const falling = p.change_7d !== null && p.change_7d < -10;
  const young = p.listed_at === null;
  if (falling && young) {
    return `Check ${p.name}’s audits and bug bounty before you enlarge the position: its TVL fell ${Math.abs(p.change_7d!)}% in a week and it has no listing date on record, so farm it small until it holds its TVL.`;
  }
  if (falling) {
    return `Check ${p.name}’s audits and bug bounty before you enlarge the position: its TVL fell ${Math.abs(p.change_7d!)}% in a week, so farm it small until it holds its TVL.`;
  }
  if (young) {
    return `Check ${p.name}’s audits and bug bounty before you enlarge the position: it has no listing date on record, so farm it small until it has run longer.`;
  }
  return `Check ${p.name}’s audits and bug bounty before you enlarge the position, and watch whether its TVL holds for a month.`;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    multiple_source: row.model.multiple_source,
    comparables: row.model.comparables,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const multiples = categoryMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_multiple: round4(multiples.global),
    multiples: multiples.table,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
