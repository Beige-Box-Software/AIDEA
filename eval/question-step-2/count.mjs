// node count.mjs results.json questions.json     (node count.mjs --self-check runs the checks at the end of this file)
// results.json:   {"q1":{"cur":[{"found":[true x6],"question":[n x6],"decisions":[n per question]}, <second judging, if any>],"one":[...],"plain8":[...]},...}
// questions.json: {"q1":{"cur":{"questions":["..."],"answers":["..."]},"one":{...},"plain8":{...}},...}
// cur is the current question step, one the one-writer step, plain8 the plain writer (PROTOCOL.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ARMS = ['cur', 'one', 'plain8'];
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const count = (list) => list.filter(Boolean).length;

/** Exact one-sided sign-flip test: the share of the 2^n sign patterns whose mean is at least the observed one. */
export function signFlipP(diffs) {
  const observed = mean(diffs);
  const all = 2 ** diffs.length;
  let up = 0;
  for (let mask = 0; mask < all; mask++) {
    if (mean(diffs.map((d, n) => ((mask >> n) & 1 ? -d : d))) >= observed - 1e-9) up++;
  }
  return up / all;
}

/** Both marks from the protocol. The first judging decides; a second one only measures agreement. */
export function marks(results) {
  const ids = Object.keys(results);
  for (const id of ids) {
    for (const arm of ARMS) {
      const first = results[id]?.[arm]?.[0];
      if (!first || !Array.isArray(first.found) || first.found.length !== 6 || first.found.some((f) => typeof f !== 'boolean')) {
        throw new Error(`${id} ${arm}: needs six true/false answers`);
      }
    }
  }
  // The marks are defined over the thirteen ideas of the protocol: an idea left out would lower the bar without a word.
  if (ids.length !== 13) throw new Error(`results.json holds ${ids.length} ideas; the marks are defined over thirteen`);
  const found = (id, arm) => count(results[id][arm][0].found);
  const gain = ids.map((id) => found(id, 'one') - found(id, 'cur'));
  const againstPlain = ids.map((id) => found(id, 'one') - found(id, 'plain8'));
  const p = signFlipP(gain);
  return {
    ids,
    found,
    gain: mean(gain),
    p,
    mark1: mean(gain) >= 0.4 - 1e-9 && p <= 0.1,
    againstPlain: mean(againstPlain),
    mark2: mean(againstPlain) >= -0.5 - 1e-9,
  };
}

function report(results, questions) {
  const m = marks(results);
  for (const id of m.ids) console.log(id, ...ARMS.map((a) => `${a} ${m.found(id, a)}`));
  console.log('facts found per idea, of 6:', ...ARMS.map((a) => `${a} ${mean(m.ids.map((id) => m.found(id, a))).toFixed(2)}`));
  for (const arm of ARMS) {
    const first = m.ids.map((id) => results[id][arm][0]);
    const facts = first.reduce((n, r) => n + count(r.found), 0);
    const decisions = first.reduce((n, r) => n + r.decisions.reduce((a, b) => a + b, 0), 0);
    const lists = m.ids.map((id) => questions[id][arm]);
    const asked = lists.reduce((n, l) => n + l.questions.length, 0);
    const words = lists.reduce((n, l) => n + l.questions.join(' ').split(/\s+/).filter(Boolean).length, 0);
    const noView = lists.reduce((n, l) => n + l.answers.filter((a) => a.trim().startsWith('I have no strong view')).length, 0);
    const byPosition = Array.from({ length: 8 }, (_, i) => first.reduce((n, r) => n + r.question.filter((q, f) => r.found[f] && q === i + 1).length, 0));
    console.log(
      arm,
      `questions per idea ${(asked / m.ids.length).toFixed(1)},`,
      `decisions asked per idea ${(decisions / m.ids.length).toFixed(1)},`,
      `facts per decision asked ${decisions ? (facts / decisions).toFixed(2) : 'n/a'},`,
      `facts per 100 question words ${words ? ((100 * facts) / words).toFixed(1) : 'n/a'},`,
      `answers with no strong view ${asked ? ((100 * noView) / asked).toFixed(0) : 0}%,`,
      `facts by question position ${byPosition.join(' ')}`,
    );
  }
  const twice = m.ids.flatMap((id) => ARMS.flatMap((a) => (results[id][a].length > 1 ? results[id][a][0].found.map((f, n) => f === results[id][a][1].found[n]) : [])));
  if (twice.length) console.log(`judges agree on ${((100 * count(twice)) / twice.length).toFixed(1)}% of ${twice.length} answers given twice`);
  console.log(`one minus cur: mean ${m.gain.toFixed(2)} facts, p ${m.p.toFixed(4)}`);
  console.log(m.mark1 ? 'MARK 1: THE ONE-WRITER STEP BRINGS OUT MORE' : 'MARK 1: NO GAIN SHOWN');
  console.log(`with p of 0.05 or less in place of 0.10, mark 1 would ${m.gain >= 0.4 - 1e-9 && m.p <= 0.05 ? '' : 'not '}have been met`);
  console.log(`one minus plain8: mean ${m.againstPlain.toFixed(2)} facts`);
  console.log(m.mark2 ? 'MARK 2: THE ONE-WRITER STEP ASKS ABOUT AS WELL AS THE PLAIN WRITER' : 'MARK 2: THE PLAIN WRITER ASKS BETTER QUESTIONS THAN THE ONE-WRITER STEP');
}

function selfCheck() {
  const judging = (n) => [{ found: Array.from({ length: 6 }, (_, i) => i < n), question: [1, 1, 1, 1, 1, 1], decisions: [1] }];
  const idea = (c, o, p8) => ({ cur: judging(c), one: judging(o), plain8: judging(p8) });
  const ideas = (make) => Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`q${i + 1}`, make(i)]));
  // Thirteen ideas that each gain one fact: every sign pattern but one has a lower mean, so p is 1/8192.
  const clear = ideas(() => idea(2, 3, 3));
  assert.equal(marks(clear).gain, 1);
  assert.equal(marks(clear).p, 1 / 8192);
  assert.equal(marks(clear).mark1, true);
  assert.equal(marks(clear).mark2, true);
  // No gain anywhere: the mean is 0, so mark 1 fails whatever p is. One fact behind the plain writer fails mark 2.
  const none = ideas(() => idea(2, 2, 3));
  assert.equal(marks(none).mark1, false);
  assert.equal(marks(none).mark2, false);
  // A mean over the mark that rests on one idea is not a gain: half of the sign patterns reach it, so p is 0.5.
  const lucky = ideas((i) => (i === 0 ? idea(0, 6, 6) : idea(2, 2, 2)));
  assert.ok(marks(lucky).gain > 0.4);
  assert.equal(marks(lucky).p, 0.5);
  assert.equal(marks(lucky).mark1, false);
  // Six ideas gain one fact and seven none: the mean is 6/13 and one pattern in 64 reaches it.
  const enough = ideas((i) => (i < 6 ? idea(2, 3, 3) : idea(2, 2, 2)));
  assert.equal(marks(enough).p, 1 / 64);
  assert.equal(marks(enough).mark1, true);
  // Five of thirteen is a mean under 0.4.
  assert.equal(marks(ideas((i) => (i < 5 ? idea(2, 3, 3) : idea(2, 2, 2)))).mark1, false);
  // A judging with one answer in place of six, and one that is missing for an arm.
  assert.throws(() => marks({ q1: { cur: [{ ...judging(1)[0], found: [true] }], one: judging(1), plain8: judging(1) } }), /q1 cur: needs six/);
  assert.throws(() => marks({ q1: { cur: judging(1), one: judging(1) } }), /q1 plain8: needs six/);
  // Twelve ideas are not the thirteen the marks are defined over.
  assert.throws(() => marks(Object.fromEntries(Object.entries(clear).slice(1))), /defined over thirteen/);
  console.log('ok: count.mjs self-check');
}

// power.mjs imports signFlipP from this file, so the report runs only when this file is the one started.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--self-check') selfCheck();
  else report(JSON.parse(readFileSync(process.argv[2], 'utf8')), JSON.parse(readFileSync(process.argv[3], 'utf8')));
}
