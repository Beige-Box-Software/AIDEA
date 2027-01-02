// node power.mjs
// How often mark 1 of PROTOCOL.md would be met, for three sizes of true gap. The spread is the one the
// first check showed between a plain writer and the current step (../question-step/results.json):
// per idea, plain8 minus new. Nothing here reads this check's own results.
import { signFlipP } from './count.mjs';

const FIRST_CHECK = [-1, 1, 1, 1, 2, 0, 0, 0, 1, 2];
const IDEAS = 13;
const RUNS = 4000;

// A small seeded generator (mulberry32), so the numbers in PROTOCOL.md can be printed again.
let state = 20270102;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = () => FIRST_CHECK[Math.floor(random() * FIRST_CHECK.length)];
const flip = (d) => (random() < 0.5 ? d : -d);

const GAPS = {
  'the gap of the first check': () => pick(),
  // Each idea is drawn from the first check's gains with chance one half, and otherwise as under "no gap":
  // the same draw with a coin-flipped sign, so its spread stays and its mean is zero.
  'half that gap': () => (random() < 0.5 ? pick() : flip(pick())),
  'no gap': () => flip(pick()),
};

for (const [name, draw] of Object.entries(GAPS)) {
  let met = 0;
  let total = 0;
  for (let run = 0; run < RUNS; run++) {
    const diffs = Array.from({ length: IDEAS }, draw);
    const mean = diffs.reduce((a, b) => a + b, 0) / IDEAS;
    total += mean;
    if (mean >= 0.4 - 1e-9 && signFlipP(diffs) <= 0.1) met++;
  }
  console.log(`${name}: true mean about ${(total / RUNS).toFixed(2)} fact, mark 1 met in ${((100 * met) / RUNS).toFixed(0)}% of ${RUNS} simulated checks`);
}
