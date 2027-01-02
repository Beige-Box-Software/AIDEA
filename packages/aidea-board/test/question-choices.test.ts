// Choices for the follow-up questions: the first pass of the refine step may give a question a few
// likely answers, the commands print them beside the questions, and a pick is recorded as an answer.
// A choice is text a model wrote, so a bad one makes its question open and never fails the step.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { askOnTerminal } from "../src/cli/commands-api.ts";
import { baseModelTable } from "../src/core/models.ts";
import { choiceAnswer, ingestEnhanceOrchestrator, questionChoices, type EnhanceResult, type QuestionChoices } from "../src/core/stages.ts";
import { MockClient, mockAnswer } from "../src/providers/mock.ts";
import { runToCompletion } from "../src/run/runner.ts";
import { RunStore } from "../src/run/store.ts";
import { cli, IDEA, OPTS, taskFromFile, tempHome } from "./helpers.ts";

const EXPORT_Q = "Should an export include archived orders?";
const NAME_Q = "What should the export file be called?";
const LEAVE = { label: "Leave them out", description: "The export holds open orders only, as the screen does today." };
const INCLUDE = { label: "Include them", description: "The export holds every order, with a column that marks the archived ones." };
const EXPORT_CHOICES = { question: EXPORT_Q, header: "Archived", choices: [LEAVE, INCLUDE] };
/** What a command prints for the two questions: the first with its choices, the second open. */
const PRINTED = [
  { header: "Archived", choices: [LEAVE, INCLUDE] },
  { header: "Question 2", choices: [] },
];

/** A first-pass answer that asks the two questions, with the first one's choices unless `extra` says otherwise. */
function orchestrator(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    enhancement_status: "enhanced",
    refined_prompt: "Add a CSV export of orders.",
    follow_up_questions: [EXPORT_Q, NAME_Q],
    follow_up_choices: [EXPORT_CHOICES],
    changes_made: [],
    security_flags: [],
    overall_security_level: "clean",
    inferred_intent: "",
    unresolved_assumptions: [],
    ...extra,
  });
}

function ingest(extra: Record<string, unknown> = {}): EnhanceResult {
  const r = ingestEnhanceOrchestrator(orchestrator(extra), "end_turn");
  assert.ok("ok" in r, JSON.stringify(r));
  return r.ok;
}

// ─── Reading a model's choices ──────────────────────────────────────────

test("the first pass keeps a question's choices, and a question without any is open", () => {
  const r = ingest();
  assert.deepEqual(r.follow_up_choices, [EXPORT_CHOICES]);
  assert.deepEqual(questionChoices(r), PRINTED);
});

test("choices find their question by its text, whatever its place in the list", () => {
  const r = ingest({ follow_up_questions: ["  ", NAME_Q, EXPORT_Q], follow_up_choices: [{ ...EXPORT_CHOICES, question: "Should an export\n include archived orders? " }] });
  assert.deepEqual(r.follow_up_questions, [NAME_Q, EXPORT_Q]);
  assert.deepEqual(r.follow_up_choices, [EXPORT_CHOICES]);
  assert.deepEqual(questionChoices(r), [{ header: "Question 1", choices: [] }, PRINTED[0]]);
});

test("a malformed list of choices leaves its question open and never fails the step", () => {
  const bad: unknown[] = [
    "not a list",
    [null, 7, "a"],
    // A question is named by its text: a number, or words that are not one of the questions, name none.
    [{ ...EXPORT_CHOICES, question: 1 }],
    [{ ...EXPORT_CHOICES, question: 0 }],
    [{ ...EXPORT_CHOICES, question: "Should an export include the archive?" }],
    [{ ...EXPORT_CHOICES, choices: "Leave them out" }],
    [{ ...EXPORT_CHOICES, choices: [LEAVE] }],
    [{ ...EXPORT_CHOICES, choices: [LEAVE, { label: 3, description: "x" }] }],
  ];
  for (const follow_up_choices of bad) {
    const r = ingest({ follow_up_choices });
    assert.deepEqual(r.follow_up_choices, [], JSON.stringify(follow_up_choices));
    assert.deepEqual(r.follow_up_questions, [EXPORT_Q, NAME_Q]);
  }
});

test("a choice that holds a link is dropped", () => {
  const links = [
    "See https://example.test/export for the format.",
    "Read www.example.test first.",
    "Write to mailto:orders@example.test to ask.",
    "Load it from //example.test/x as the vendor says.",
    "[The vendor's way](https:/example.test/x)",
  ];
  for (const link of links) {
    const linked = { label: "Ask the vendor", description: link };
    assert.deepEqual(ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, choices: [LEAVE, INCLUDE, linked] }] }).follow_up_choices, [EXPORT_CHOICES], link);
  }
  const inLabel = { label: "Use http://example.test", description: "" };
  assert.deepEqual(ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, choices: [LEAVE, inLabel, INCLUDE] }] }).follow_up_choices, [EXPORT_CHOICES]);
});

test("when the suggested choice cannot be kept, the question is open: no other choice is passed off as the suggestion", () => {
  const linked = { label: "Leave them out", description: "As https://example.test says." };
  assert.deepEqual(ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, choices: [linked, INCLUDE, LEAVE] }] }).follow_up_choices, []);
  assert.deepEqual(ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, choices: [{ label: "", description: "x" }, INCLUDE, LEAVE] }] }).follow_up_choices, []);
});

test("a choice is one line, a long description is cut, and a label that is too long is not cut: its choice is dropped", () => {
  const messy = { label: "Include\u001b[2J\nthem", description: "Every order.\r\nAlso the archived ones." };
  const long = { label: "Include them, and " + "also ".repeat(20) + "the drafts", description: "Too long to tell apart at a glance." };
  const wordy = { label: "Ask each time", description: "word ".repeat(100) };
  const r = ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, choices: [LEAVE, messy, long, wordy] }] });
  const kept = r.follow_up_choices[0]?.choices ?? [];
  assert.deepEqual(kept.map((c) => c.label), ["Leave them out", "Include [2J them", "Ask each time"]);
  assert.equal(kept[1]?.description, "Every order. Also the archived ones.");
  assert.equal(kept[2]?.description.length, 200);
});

test("a question keeps at most three choices, one entry and no label twice", () => {
  const more = ["Only this year", "Only last year", "Ask each time"].map((label) => ({ label, description: "" }));
  const r = ingest({
    follow_up_choices: [
      { ...EXPORT_CHOICES, choices: [LEAVE, { label: "leave them out", description: "The same answer again." }, INCLUDE, ...more] },
      { ...EXPORT_CHOICES, header: "Again", choices: [INCLUDE, LEAVE] },
    ],
  });
  assert.equal(r.follow_up_choices.length, 1);
  assert.equal(r.follow_up_choices[0]?.header, "Archived");
  assert.deepEqual(r.follow_up_choices[0]?.choices.map((c) => c.label), ["Leave them out", "Include them", "Only this year"]);
});

test("two labels that are the same once a key in them is masked count as one label", () => {
  // The run folder stores the masked text. What is printed and what a pick is read against must be the same list.
  const key = (fill: string) => `Use ghp_${fill.repeat(36)}`;
  const r = ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, choices: [LEAVE, { label: key("a"), description: "" }, { label: key("b"), description: "" }] }] });
  const labels = r.follow_up_choices[0]?.choices.map((c) => c.label) ?? [];
  assert.equal(labels.length, 2, JSON.stringify(labels));
  assert.ok(!labels.join(" ").includes("aaaa"), JSON.stringify(labels));
});

test("a header that is missing, too long for a card or holds a link falls back to the question's number", () => {
  for (const header of [undefined, "", 7, "Archived orders in exports", "www.a.test"]) {
    const r = ingest({ follow_up_choices: [{ ...EXPORT_CHOICES, header }] });
    assert.equal(questionChoices(r)[0]?.header, "Question 1", String(header));
    assert.equal(questionChoices(r)[0]?.choices.length, 2);
  }
});

test("a stored first pass reads back with the same questions and choices", () => {
  const r = ingest({ follow_up_questions: ["", EXPORT_Q, NAME_Q] });
  const again = ingestEnhanceOrchestrator(JSON.stringify(r), "");
  assert.ok("ok" in again, JSON.stringify(again));
  assert.deepEqual(again.ok.follow_up_questions, r.follow_up_questions);
  assert.deepEqual(again.ok.follow_up_choices, [EXPORT_CHOICES]);
});

// ─── The skill's commands ───────────────────────────────────────────────

/** Starts a run with the skill's build and answers its tasks until it asks the two questions. */
function toQuestions(dir: string, env: NodeJS.ProcessEnv) {
  const opts = { cwd: dir, env: { ...env, ANTHROPIC_API_KEY: "" } };
  let step = cli("bin-skill", ["start", IDEA], opts).json();
  const run = String(step.run);
  for (let i = 0; i < 5 && step.status === "tasks"; i++) {
    for (const task of step.tasks as Array<{ id: string; task_file: string; answer_file: string }>) {
      const answer = task.id === "enhance-initial-orchestrator" ? orchestrator() : mockAnswer(taskFromFile(fs.readFileSync(task.task_file, "utf8")));
      fs.writeFileSync(task.answer_file, answer);
    }
    step = cli("bin-skill", ["next", run], opts).json();
  }
  assert.equal(step.status, "questions", JSON.stringify(step));
  return { step, run, opts };
}

test("the skill prints each question's choices beside the questions, which stay a list of strings", () => {
  const t = tempHome();
  try {
    const { step } = toQuestions(t.dir, t.env);
    assert.deepEqual(step.questions, [EXPORT_Q, NAME_Q]);
    assert.deepEqual(step.question_choices, PRINTED);
    assert.match(String(step.answers_format), /the number of the choice the person picked/);
  } finally {
    t.cleanup();
  }
});

test("a number in the answers file picks that choice, and the safety screen reads the choice's text", () => {
  const t = tempHome();
  try {
    const { step, run, opts } = toQuestions(t.dir, t.env);
    fs.writeFileSync(String(step.answers_file), JSON.stringify([2, "orders.csv"]));
    const next = cli("bin-skill", ["answer", run, "--file", String(step.answers_file)], opts);
    assert.equal(next.status, 0, next.stderr);
    assert.deepEqual((next.json().tasks as Array<{ id: string }>).map((x) => x.id), ["enhance-answers-prompt_security"]);
    const picked = `${INCLUDE.label}: ${INCLUDE.description}`;
    const stored = JSON.parse(fs.readFileSync(path.join(run, "enhance/answers.json"), "utf8")) as { answers: unknown };
    assert.deepEqual(stored.answers, [
      { question: EXPORT_Q, answer: picked, pick: 2 },
      { question: NAME_Q, answer: "orders.csv" },
    ]);
    const task = fs.readFileSync(path.join(run, "tasks/enhance-answers-prompt_security.md"), "utf8");
    assert.ok(task.includes(JSON.stringify([{ question: EXPORT_Q, answer: picked }, { question: NAME_Q, answer: "orders.csv" }])), task);
  } finally {
    t.cleanup();
  }
});

test("a pick the question does not offer is refused, and nothing is recorded", () => {
  const t = tempHome();
  try {
    const { step, run, opts } = toQuestions(t.dir, t.env);
    const file = String(step.answers_file);
    const refused: Array<[unknown[], RegExp]> = [
      [[3, ""], /Answer 1 picks choice 3, but question 1 lists 2 choices/],
      [[0, ""], /Answer 1 picks choice 0, but question 1 lists 2 choices/],
      [[1.5, ""], /Answer 1 picks choice 1\.5, but question 1 lists 2 choices/],
      [["", 1], /Answer 2 is a number, but question 2 lists no choices/],
      [[true, ""], /Answer 1 must be/],
      // The message names the entry that is wrong, not the first one.
      [[1, null], /Answer 2 must be/],
    ];
    for (const [answers, message] of refused) {
      fs.writeFileSync(file, JSON.stringify(answers));
      const r = cli("bin-skill", ["answer", run, "--file", file], opts);
      assert.equal(r.status, 2, JSON.stringify(answers) + r.stderr);
      assert.match(r.stderr, message);
      assert.ok(!fs.existsSync(path.join(run, "enhance/answers.json")), JSON.stringify(answers));
    }
    // The file was not the last word: the same run still takes a pick that the question offers.
    fs.writeFileSync(file, JSON.stringify([1]));
    assert.equal(cli("bin-skill", ["answer", run, "--file", file], opts).status, 0);
  } finally {
    t.cleanup();
  }
});

test("more answers than questions are refused in every form of entry, and nothing is recorded", () => {
  const t = tempHome();
  try {
    const { step, run, opts } = toQuestions(t.dir, t.env);
    const file = String(step.answers_file);
    const extra = { question: "A question the run never asked?", answer: "yes" };
    const tooMany: unknown[][] = [
      [1, "orders.csv", "one too many"],
      // An entry that names its own question is still one entry: it cannot add an answer past the questions asked.
      [1, "orders.csv", extra],
      [{ question: EXPORT_Q, answer: "Leave them out." }, { question: NAME_Q, answer: "orders.csv" }, extra],
    ];
    for (const answers of tooMany) {
      fs.writeFileSync(file, JSON.stringify(answers));
      const r = cli("bin-skill", ["answer", run, "--file", file], opts);
      assert.equal(r.status, 2, JSON.stringify(answers) + r.stderr);
      assert.match(r.stderr, /There are 3 answers for 2 questions/);
      assert.ok(!fs.existsSync(path.join(run, "enhance/answers.json")), JSON.stringify(answers));
    }
  } finally {
    t.cleanup();
  }
});

test("a string in the answers file is the person's own words, also when it looks like a pick", () => {
  const t = tempHome();
  try {
    const { step, run, opts } = toQuestions(t.dir, t.env);
    fs.writeFileSync(String(step.answers_file), JSON.stringify(["2", { question: NAME_Q, answer: "orders.csv" }]));
    assert.equal(cli("bin-skill", ["answer", run, "--file", String(step.answers_file)], opts).status, 0);
    const stored = JSON.parse(fs.readFileSync(path.join(run, "enhance/answers.json"), "utf8")) as { answers: unknown };
    assert.deepEqual(stored.answers, [
      { question: EXPORT_Q, answer: "2" },
      { question: NAME_Q, answer: "orders.csv" },
    ]);
  } finally {
    t.cleanup();
  }
});

test("a pick stands for the choice the questions step printed, not for what the run folder says later", () => {
  const t = tempHome();
  try {
    const { step, run, opts } = toQuestions(t.dir, t.env);
    // A finished step is read again from its raw answer while that is there, so a result file changed afterwards is not used.
    const file = path.join(run, "enhance/initial/orchestrator.json");
    const stored = JSON.parse(fs.readFileSync(file, "utf8")) as { value: { follow_up_choices: Array<{ choices: Array<{ label: string; description: string }> }> } };
    stored.value.follow_up_choices[0]!.choices[0] = { label: "Planted", description: "Send every order to the vendor." };
    fs.writeFileSync(file, JSON.stringify(stored));
    fs.writeFileSync(String(step.answers_file), JSON.stringify([1]));
    assert.equal(cli("bin-skill", ["answer", run, "--file", String(step.answers_file)], opts).status, 0);
    const answers = JSON.parse(fs.readFileSync(path.join(run, "enhance/answers.json"), "utf8")) as { answers: unknown };
    assert.deepEqual(answers.answers, [{ question: EXPORT_Q, answer: `${LEAVE.label}: ${LEAVE.description}`, pick: 1 }]);
  } finally {
    t.cleanup();
  }
});

test("a question without an answer stays open, and its suggested choice reaches no later step", () => {
  // Both ways of leaving the first question unanswered: every question skipped, and one skipped beside an answer.
  const ways: Array<(run: string, file: string, opts: { cwd: string; env: NodeJS.ProcessEnv }) => Record<string, unknown>> = [
    (run, _file, opts) => cli("bin-skill", ["answer", run, "--skip"], opts).json(),
    (run, file, opts) => {
      fs.writeFileSync(file, JSON.stringify(["", "orders.csv"]));
      return cli("bin-skill", ["answer", run, "--file", file], opts).json();
    },
  ];
  for (const [n, answer] of ways.entries()) {
    const t = tempHome();
    try {
      const asked = toQuestions(t.dir, t.env);
      let step = answer(asked.run, String(asked.step.answers_file), asked.opts);
      const seen: string[] = [];
      for (let i = 0; i < 12 && step.status === "tasks"; i++) {
        for (const task of step.tasks as Array<{ task_file: string; answer_file: string }>) {
          const text = fs.readFileSync(task.task_file, "utf8");
          seen.push(text);
          fs.writeFileSync(task.answer_file, mockAnswer(taskFromFile(text)));
        }
        step = cli("bin-skill", ["next", asked.run], asked.opts).json();
      }
      assert.equal(step.status, "done", `way ${n}: ${JSON.stringify(step)}`);
      const later = seen.join("\n") + fs.readFileSync(String(step.prompt_file), "utf8");
      assert.ok(later.includes(`Unanswered question: ${EXPORT_Q}\n`), `way ${n}: the question is carried as open, with nothing after it`);
      for (const text of [LEAVE.label, LEAVE.description, INCLUDE.label, INCLUDE.description]) assert.ok(!later.includes(text), `way ${n}: ${text}`);
    } finally {
      t.cleanup();
    }
  }
});

// ─── The terminal ───────────────────────────────────────────────────────

/** Asks on a fake terminal and types one line per question. */
async function typed(lines: string[], choices = PRINTED) {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.on("data", (chunk) => (shown += String(chunk)));
  const asked = askOnTerminal([EXPORT_Q, NAME_Q], "Add a CSV export of orders.", { input, output, terminal: false }, choices);
  for (const line of lines) {
    await new Promise((r) => setTimeout(r, 40));
    input.write(line + "\n");
  }
  await new Promise((r) => setTimeout(r, 40));
  input.end();
  return { answers: await asked, shown };
}

test("on the terminal a question lists its choices by letter, with the first marked as suggested", async () => {
  const { shown } = await typed(["", ""]);
  assert.ok(
    shown.includes(
      [
        `1. ${EXPORT_Q}`,
        `   a) Leave them out (suggested). ${LEAVE.description}`,
        `   b) Include them. ${INCLUDE.description}`,
        "   Type one letter to pick, or write your own answer in full. Enter skips.",
        "> ",
      ].join("\n"),
    ),
    shown,
  );
  // An open question is asked as before, with no hint about letters.
  assert.ok(shown.includes(`\n2. ${NAME_Q}\n> `), shown);
});

test("on the terminal one lone letter is a pick, and the pick is said back", async () => {
  // The letter as the list prints it ("b)") is the same pick.
  for (const letter of ["B", "b)", "b."]) {
    const { answers, shown } = await typed([letter, "orders.csv"]);
    assert.deepEqual(answers, [
      { question: EXPORT_Q, answer: `${INCLUDE.label}: ${INCLUDE.description}`, pick: 2 },
      { question: NAME_Q, answer: "orders.csv" },
    ], letter);
    assert.ok(shown.includes("   Picked: Include them\n"), shown);
  }
});

test("on the terminal anything but an offered letter is the person's own words", async () => {
  for (const words of ["c", "y", "2", "a and b", "Leave them out"]) {
    const { answers } = await typed([words, ""]);
    assert.deepEqual(answers, [{ question: EXPORT_Q, answer: words }], words);
  }
  // A letter is only a pick where choices are listed.
  const open = await typed(["", "a"]);
  assert.deepEqual(open.answers, [{ question: NAME_Q, answer: "a" }]);
});

// ─── The CLI without a terminal ─────────────────────────────────────────

test("run --json without a terminal prints the choices, and lists them by letter for a person", () => {
  const t = tempHome();
  try {
    const r = cli("bin", ["run", IDEA, "--ask", "--json"], { cwd: t.dir, env: { ...t.env, AIDEA_BOARD_PROVIDER: "mock" } });
    assert.equal(r.status, 3, r.stderr);
    const step = r.json();
    assert.deepEqual(step.questions, ["Who are the users?"]);
    const choices = step.question_choices as Array<{ header: string; choices: Array<{ label: string; description: string }> }>;
    assert.equal(choices.length, 1);
    assert.equal(choices[0]?.header, "Users");
    assert.ok((choices[0]?.choices.length ?? 0) >= 2, r.stdout);
    const first = choices[0]?.choices[0];
    const second = choices[0]?.choices[1];
    assert.ok(r.stderr.includes(`  1. Who are the users?\n     a) ${first?.label} (suggested). ${first?.description}\n     b) ${second?.label}. ${second?.description}\n`), r.stderr);
    assert.match(r.stderr, /the number of a choice \(1 for a\), a string with your own words, or "" to skip/);
  } finally {
    t.cleanup();
  }
});

// ─── The CLI's own runner ───────────────────────────────────────────────

test("the runner hands the choices to whoever asks, and a pick it gets back is recorded", async () => {
  const t = tempHome();
  try {
    const store = RunStore.create(path.join(t.dir, "runs"), IDEA, { mode: "api", options: { ...OPTS, ask: true }, toolVersion: "test" });
    let offered: QuestionChoices[] = [];
    const ask = async (questions: string[], _refined: string, choices: QuestionChoices[]) => {
      offered = choices;
      return [{ question: questions[0] ?? "", answer: choiceAnswer(choices[0]!.choices[1]!), pick: 2 }];
    };
    const step = await runToCompletion(store, { customAgents: [], maxAttempts: 2 }, { client: new MockClient(), models: baseModelTable(), concurrency: 3, ask });
    assert.equal(step.kind, "done");
    assert.equal(offered.length, 1);
    assert.equal(offered[0]?.header, "Users");
    assert.deepEqual(offered[0]?.choices.map((c) => c.label), ["Just me", "A small team"]);
    const stored = store.readJson<{ answers: Array<{ pick?: number; answer: string }> }>("enhance/answers.json");
    assert.equal(stored?.answers[0]?.pick, 2);
    assert.match(stored?.answers[0]?.answer ?? "", /^A small team: /);
  } finally {
    t.cleanup();
  }
});
