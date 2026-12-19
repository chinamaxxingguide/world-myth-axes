// Checks that this repo's data and code are the same thing the site runs.
//   1. data shape: 24 pools, 200 types, every value on one of the five levels
//   2. arithmetic: score.mjs vs. the verbatim inline scorer copied out of
//      worldmythguide.com/myth/test-greek.html, on 400 random answer sets
// Run: node verify.mjs

import { AXES, LEVELS, WEIGHTS, EPS, loadData, rankPool, poolStats, fromAnswers } from './score.mjs';

let failures = 0;
const ok = (cond, msg) => {
  console.log((cond ? 'PASS  ' : 'FAIL  ') + msg);
  if (!cond) failures += 1;
};

const data = await loadData();

const poolKeys = Object.keys(data.pools);
ok(poolKeys.length === 24, `24 pools (got ${poolKeys.length})`);

let types = 0;
const bad = [];
for (const key of poolKeys) {
  for (const [slug, f] of Object.entries(data.pools[key].figures)) {
    types += 1;
    for (const ax of AXES) {
      if (!LEVELS.includes(f.a[ax])) bad.push(`${key}/${slug}.${ax}=${f.a[ax]}`);
    }
    if (AXES.some((ax) => !(ax in f.a))) bad.push(`${key}/${slug} missing axis`);
  }
}
ok(types === 200, `200 types (got ${types})`);
ok(bad.length === 0, `every value on one of ${LEVELS.join('/')} (${bad.length} bad${bad.length ? ': ' + bad.slice(0, 5).join(', ') : ''})`);

// --- the site's scorer, copied verbatim from test-greek.html, with POOL injected ---
function siteScorer(POOL, answers) {
  const W = { inner: 1, solitude: 1, motion: 0.8, ritual: 0.8, appetite: 0.7, turn: 1 };
  const user = {};
  AXES.forEach(function (ax) {
    var v = answers.filter(function (a) { return a.axis === ax; }).map(function (a) { return a.score; });
    user[ax] = v.length ? v.reduce(function (s, x) { return s + x; }, 0) / v.length : 50;
  });
  var mu = {}, sd = {};
  AXES.forEach(function (ax) {
    var vals = POOL.map(function (f) { return f.a[ax]; });
    mu[ax] = vals.reduce(function (s, v) { return s + v; }, 0) / vals.length;
    var m = mu[ax];
    sd[ax] = Math.sqrt(vals.reduce(function (s, v) { return s + Math.pow(v - m, 2); }, 0) / vals.length) || 1;
  });
  function z(ax, v) { return (v - mu[ax]) / sd[ax]; }
  var ranked = POOL.map(function (f) {
    var d = Math.sqrt(AXES.reduce(function (s, ax) {
      return s + W[ax] * Math.pow(z(ax, user[ax]) - z(ax, f.a[ax]), 2);
    }, 0));
    return { slug: f.slug, d: d };
  }).sort(function (a, b) { return a.d - b.d; });
  return { first: ranked[0].slug, second: ranked[1] ? ranked[1].slug : null, d: ranked[0].d, secondD: ranked[1] ? ranked[1].d : Infinity };
}

let compared = 0;
let ties = 0;
const mismatches = [];
for (const key of poolKeys) {
  const figures = data.pools[key].figures;
  const POOL = Object.entries(figures).map(([slug, f]) => ({ slug, name: f.name, a: f.a }));
  for (let t = 0; t < 400; t += 1) {
    const answers = [];
    for (let q = 0; q < 12; q += 1) {
      answers.push({ axis: AXES[q % AXES.length], score: LEVELS[Math.floor(Math.random() * LEVELS.length)] });
    }
    const mine = rankPool(figures, fromAnswers(answers));
    const site = siteScorer(POOL, answers);
    compared += 1;
    if (Math.abs(mine[0].distance - site.d) > EPS) {
      mismatches.push(`${key}: distance ${mine[0].distance} vs site ${site.d}`);
      continue;
    }
    if (mine[0].slug !== site.first) {
      // A gap below tolerance is a true tie; either order is the same answer.
      if (Math.abs(site.d - site.secondD) <= EPS) ties += 1;
      else mismatches.push(`${key}: first place ${mine[0].slug} vs site ${site.first}`);
    }
  }
}
ok(compared === 24 * 400 && mismatches.length === 0,
  `${compared} random answer sets reproduce the site's inline scorer` +
  (ties ? ` (${ties} exact ties, order decided by plate order on both sides)` : '') +
  (mismatches.length ? ` — ${mismatches.length} mismatched, first: ${mismatches[0]}` : ''));

// --- distance must be 0 for a figure scored against itself ---
let selfOk = true;
for (const key of poolKeys) {
  const figures = data.pools[key].figures;
  const stats = poolStats(figures);
  for (const f of Object.values(figures)) {
    const r = rankPool(figures, f.a);
    if (r[0].slug !== Object.keys(figures).find((s) => figures[s] === f) || r[0].distance > 1e-12) selfOk = false;
  }
}
ok(selfOk, 'every figure is its own nearest match at distance 0');

console.log(`\n${failures === 0 ? 'all checks passed' : failures + ' check(s) failed'}`);
process.exit(failures === 0 ? 0 : 1);
