// Reference implementation of the World Myth Atlas six-axis match.
// This is the same arithmetic the browser runs on worldmythguide.com/myth/test-*.html,
// extracted so it can be read, re-run and argued with.
//
//   node score.mjs --pool greek --axes inner:71,solitude:50,motion:29,ritual:92,appetite:50,turn:71
//   node score.mjs --pool norse --answers inner:71,inner:92,ritual:29
//
// No dependencies. ESM. Node 18+.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const AXES = ['inner', 'solitude', 'motion', 'ritual', 'appetite', 'turn'];

// Axis weights. The two axes that carry the most information about a figure
// (what it is, and whether it answers) count 1; motion and ritual 0.8; appetite 0.7.
export const WEIGHTS = { inner: 1, solitude: 1, motion: 0.8, ritual: 0.8, appetite: 0.7, turn: 1 };

// The only five values that occur. Ordinal, not a measurement.
export const LEVELS = [8, 29, 50, 71, 92];

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function loadData(file = path.join(HERE, 'axes.json')) {
  return JSON.parse(await readFile(file, 'utf8'));
}

/**
 * Mean and standard deviation of each axis inside one pool.
 * Normalisation is pool-relative on purpose: a pool of nine sea-and-house gods
 * and a pool of eight sky gods do not share a scale.
 */
export function poolStats(figures) {
  const mu = {};
  const sd = {};
  for (const ax of AXES) {
    const vals = Object.values(figures).map((f) => f.a[ax]);
    const m = vals.reduce((s, v) => s + v, 0) / vals.length;
    mu[ax] = m;
    const variance = vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length;
    sd[ax] = Math.sqrt(variance) || 1;
  }
  return { mu, sd };
}

/** z-score of a value on an axis, given that pool's statistics. */
export function z(stats, axis, value) {
  return (value - stats.mu[axis]) / stats.sd[axis];
}

/**
 * Weighted Euclidean distance between a user vector and one figure.
 * d = sqrt( Σ_axis  W[axis] · ( z(user) − z(figure) )² )
 */
export function distance(stats, user, figure) {
  let sum = 0;
  for (const ax of AXES) {
    const dz = z(stats, ax, user[ax]) - z(stats, ax, figure.a[ax]);
    sum += WEIGHTS[ax] * dz * dz;
  }
  return Math.sqrt(sum);
}

// Distances closer than this are the same distance. Sums of six squares differ in
// their last bit between JavaScript engines, Python, Go and hand arithmetic; without
// a tolerance, two figures who tie exactly would rank differently per language.
export const EPS = 1e-9;

/**
 * Every figure in the pool, nearest first.
 * Exact ties keep the order the figures appear in axes.json (plate order).
 */
export function rankPool(figures, user) {
  const stats = poolStats(figures);
  return Object.entries(figures)
    .map(([slug, f], i) => ({ slug, name: f.name, distance: distance(stats, user, f), plate: i }))
    .sort((a, b) => {
      const d = a.distance - b.distance;
      return Math.abs(d) > EPS ? d : a.plate - b.plate;
    });
}

/**
 * Answers -> axis vector. Each axis value is the mean of the answers that load on it.
 * An axis with no answer falls back to 50, the neutral level.
 */
export function fromAnswers(answers) {
  const user = {};
  for (const ax of AXES) {
    const vals = answers.filter((a) => a.axis === ax).map((a) => a.score);
    user[ax] = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 50;
  }
  return user;
}

/** Convenience: whole result the site would render for a completed test. */
export function read(data, poolKey, user) {
  const pool = data.pools[poolKey];
  if (!pool) throw new Error(`no such pool: ${poolKey}`);
  const ranked = rankPool(pool.figures, user);
  return {
    pool: poolKey,
    poolName: pool.name,
    figure: ranked[0].slug,
    figureName: ranked[0].name,
    near: ranked[1] ? ranked[1].slug : null,
    ranked,
    axes: AXES.reduce((o, ax) => ((o[ax] = Math.round(user[ax])), o), {})
  };
}

function parsePairs(str) {
  return Object.fromEntries(
    str.split(',').map((kv) => {
      const [k, v] = kv.split(':');
      if (!AXES.includes(k)) throw new Error(`unknown axis: ${k}`);
      const n = Number(v);
      if (!LEVELS.includes(n)) throw new Error(`level must be one of ${LEVELS.join(', ')}: got ${v}`);
      return [k, n];
    })
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (flag) => {
    const i = argv.indexOf(flag);
    return i === -1 ? null : argv[i + 1];
  };
  const data = await loadData();
  const pool = arg('--pool') || 'greek';
  let user;
  if (arg('--answers')) {
    user = fromAnswers(
      arg('--answers')
        .split(',')
        .map((kv) => {
          const [axis, score] = kv.split(':');
          return { axis, score: Number(score) };
        })
    );
  } else if (arg('--axes')) {
    user = AXES.reduce((o, ax) => ((o[ax] = 50), o), {});
    Object.assign(user, parsePairs(arg('--axes')));
  } else {
    console.log('usage: node score.mjs --pool greek --axes inner:71,solitude:50,...');
    process.exit(1);
  }
  const out = read(data, pool, user);
  console.log(`pool: ${out.poolName} (${pool})`);
  console.log(`axes: ${AXES.map((a) => a + '=' + out.axes[a]).join('  ')}`);
  for (const r of out.ranked) {
    console.log(`${r.distance.toFixed(4)}  ${r.slug.padEnd(16)} ${r.name}`);
  }
  console.log(`\nreading: ${out.figureName}` + (out.near ? ` (nearest neighbour: ${out.near})` : ''));
}
