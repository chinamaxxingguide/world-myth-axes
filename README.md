# world-myth-axes

The six-axis data and the scorer behind [World Myth Atlas](https://worldmythguide.com/) — 200 myth types across 24 tradition pools, each one positioned on the same six axes.

This repository exists so that the atlas can be checked, quoted and contradicted. Nothing here is a black box: the numbers are in `axes.json`, the arithmetic is in `score.mjs` (one file, no dependencies), and `verify.mjs` re-derives every result against the scorer that actually runs in the browser on the site.

- Method and sources: <https://worldmythguide.com/method/>
- All 24 charts: <https://worldmythguide.com/method/pools/>
- Take a test: <https://worldmythguide.com/myth/>

## What the data is

Every type in the atlas — Athena, Odin, Inanna, Xiwangmu, Māui, Eshu, and 194 others — is a position on six axes, not a score on a personality scale. The axes describe **how a figure behaves in its own texts**: how far it acts from the inside of a house, a body or a mind; whether it is alone or among others; whether it travels; how much of it is procedure; how much of it is appetite; and whether it answers, on what terms.

The values were assigned per figure, per axis, from the primary record, and each one is argued on that figure's own sheet (see `/myth/types/*` on the site). They are **ordinal**: five possible values, nothing in between, because nothing in the texts supports more precision than that.

There is no user data in this repository and no model weights. It is a table and a formula.

## Files

| File | What it is |
|---|---|
| `axes.json` | 24 pools, 200 types, six axis values each. The data. |
| `score.mjs` | Reference implementation of the match. No dependencies. |
| `verify.mjs` | Checks the data shape and reproduces the site's inline scorer on 9,600 random answer sets. |
| `LICENSE` | MIT, for the code. |
| `DATA-LICENSE.md` | CC BY 4.0, for `axes.json` and the charts. |
| `CITATION.cff` | Machine-readable citation. |

## The six axes

| Axis | High (92, 71) | Low (8, 29) | Weight |
|---|---|---|---|
| `inner` | acts from inside — a house, a body, a mind, a hidden place | acts out in the open, in public, in the plain air | 1 |
| `solitude` | power exercised alone; single-handed, unshared | power exercised among others, in assembly, in a pair | 1 |
| `motion` | travels — crosses, wanders, descends, is sent | stays; the place is the point | 0.8 |
| `ritual` | procedure: the right words, the right order, the right day | no procedure; it simply acts | 0.8 |
| `appetite` | wanting: hunger, desire, acquisition, the thing that must be fed | no appetite in the text; it is not fed and does not consume | 0.7 |
| `turn` | answers, and on terms — mercy, refusal, the bargain | does not answer; it happens to you | 1 |

The weights are part of the method, not a tuning knob: `inner` and `turn` carry the most information about a figure (what it is, and whether it can be addressed), `motion` and `ritual` slightly less, `appetite` least — because appetite is the axis most often present in a text without being determinative.

## The five levels

```
8   29   50   71   92
```

Five evenly spaced slots on a 0–100 display scale, centred on 50 with a step of 21. They are **ordinal positions**: 71 means "high", not "71 out of 100". A value of 50 means the record is genuinely mixed or silent, not "average".

## The pools

| key | Pool | Types | key | Pool | Types |
|---|---|---:|---|---|---:|
| `greek` | Greek | 9 | `cn` | Chinese | 8 |
| `norse` | Norse | 8 | `japan` | Japanese | 10 |
| `egypt` | Egyptian | 9 | `kr` | Korean | 8 |
| `meso` | Mesopotamian | 8 | `india` | Vedic | 8 |
| `rome` | Roman | 8 | `pe` | Persian (Zoroastrian) | 8 |
| `celtic` | Celtic | 8 | `ar` | Armenian | 8 |
| `slavic` | Slavic | 8 | `ht` | Hittite | 8 |
| `fi` | Finnish | 8 | `ug` | Ugaritic | 8 |
| `bal` | Baltic | 8 | `am` | Andean | 8 |
| `et` | Etruscan | 8 | `az` | Aztec | 8 |
| `po` | Polynesian | 8 | `yo` | Yoruba | 8 |
| `pu` | Punic | 8 | `patron` | Patron (cross-tradition) | 12 |

A figure can appear in two pools — Thor is in `norse` and in `patron`, Shamash in `meso` and in `patron`. The Patron pool is the cross-tradition pool used by the "which figure is your patron" test; its values are the same values, weighted the same way.

## The scoring

Answers are averaged per axis, the pool is normalised on itself, and each figure is ranked by weighted Euclidean distance in z-space.

1. **Answers → a vector.** Each answer scores one axis at one of the five levels. A user's value on an axis is the mean of the answers that load on it. An axis with no answer falls back to 50.
2. **Normalise inside the pool.** For each axis, take the mean `μ` and standard deviation `σ` over the figures *in that pool only*. A pool of nine household gods and a pool of eight sky gods do not share a scale, so they are not normalised together.
3. **Distance.** For every figure in the pool:

```
d = sqrt( Σ over six axes  W[axis] · ( z(user,axis) − z(figure,axis) )² )
   where z(axis, v) = (v − μ[axis]) / σ[axis]
```

4. **Rank.** Lowest distance wins. Second place is the "nearest neighbour" shown on the result page.

```js
// the whole thing, from score.mjs
export function distance(stats, user, figure) {
  let sum = 0;
  for (const ax of AXES) {
    const dz = z(stats, ax, user[ax]) - z(stats, ax, figure.a[ax]);
    sum += WEIGHTS[ax] * dz * dz;
  }
  return Math.sqrt(sum);
}
```

### Ties

Two figures can land on exactly the same distance — it happens in the symmetrical pools (Baltic, Etruscan). The site keeps whichever figure comes first in the pool's own plate order, and this implementation does the same, comparing distances with a tolerance of `1e-9` so that a reimplementation in another language, whose six-term sums differ in the last bit, gets the same answer rather than a coin flip. `verify.mjs` reports how many of its 9,600 random cases are exact ties.

## A worked example

Greek pool, a user who scored `inner 71 · solitude 50 · motion 29 · ritual 92 · appetite 50 · turn 71`.

Pool statistics: `μ = 59.33, 54.67, 45.33, 71.00, 54.67, 59.33` and `σ = 17.46, 19.24, 13.20, 26.19, 19.24, 22.38`.

| Figure | Distance | Where the distance comes from |
|---|---:|---|
| Athena | **0.7171** | matches on five axes; the whole gap is `ritual`, 92 against her 71 (`z` 0.802 vs 0.000, term 0.514, ×0.8 weight) |
| Hera | 1.4393 | `solitude` 50 against 29 (term 1.191) and `turn` 71 against 50 (term 0.880) |
| Hecate | 2.3544 | `inner` 71 vs 92, `solitude` 50 vs 71, `motion` 29 vs 50 |
| Demeter | 2.3552 | — |
| Hestia | 2.4087 | — |

The reading is Athena, nearest neighbour Hera. Reproduce it:

```console
$ node score.mjs --pool greek --axes inner:71,solitude:50,motion:29,ritual:92,appetite:50,turn:71
pool: Greek (greek)
axes: inner=71  solitude=50  motion=29  ritual=92  appetite=50  turn=71
0.7171  athena           Athena
1.4393  hera             Hera
2.3544  hecate           Hecate
...
reading: Athena (nearest neighbour: hera)
```

## What this is not

- **Not a psychometric instrument.** It has not been validated against any population, and it makes no claim to reliability or to predictive power.
- **Not a personality type system.** Nothing here says a person *is* a myth. It says: of the figures in this pool, this set of answers most resembles this one, and here is the arithmetic, which you are free to disagree with.
- **Not a claim that the values are objective.** Each value is a judgement about a text, made by a named editor, dated, and open to correction. The site keeps a public list of corrections at <https://worldmythguide.com/method/#corrections>.
- **Not complete.** 24 pools is not the world's mythology. The gaps are listed on the method page.

## Verify it yourself

```console
$ node verify.mjs
PASS  24 pools (got 24)
PASS  200 types (got 200)
PASS  every value on one of 8/29/50/71/92 (0 bad)
PASS  9600 random answer sets reproduce the site's inline scorer (10 exact ties, order decided by plate order on both sides)
PASS  every figure is its own nearest match at distance 0

all checks passed
```

`verify.mjs` contains a verbatim copy of the scorer embedded in `worldmythguide.com/myth/test-greek.html`, so the comparison is against the code that is actually served, not against a description of it.

## Citing this

```bibtex
@misc{worldmythaxes,
  title        = {World Myth Atlas: six-axis scores for 200 myth types},
  author       = {Qing, Hang},
  year         = {2026},
  howpublished = {\url{https://worldmythguide.com/method/pools/}},
  note         = {Data: CC BY 4.0. Code: MIT.}
}
```

Plain text, for a footnote:

> World Myth Atlas, "The twenty-four pools on six axes", <https://worldmythguide.com/method/pools/>, accessed YYYY-MM-DD.

If you use a chart, cite it by figure number — each of the 24 charts on the pools page is numbered (Figure 01–24), and the number is stable.

## Licence

- **Code** (`score.mjs`, `verify.mjs`): MIT, see `LICENSE`.
- **Data and charts** (`axes.json`, the 24 SVGs on the pools page): CC BY 4.0, see `DATA-LICENSE.md`. Attribution: *World Myth Atlas, worldmythguide.com*.

Corrections are welcome as issues. If a value is wrong against the text it cites, say which text and which line, and it will be changed on the site first and in this repository second — in that order, so that the two never disagree.

## Where this data is used

These axes are the scoring layer of **Myth Identity**, the 200-type test across 24 traditions at [worldmythguide.com/myth](https://worldmythguide.com/myth/). The method page explains how the axes were built; the test page carries a "How to cite" line that points back here.

If you quote it, cite the version (v1.0.0). Corrections are then auditable instead of silent.
