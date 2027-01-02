// Turns each pipeline stage into provider-neutral model tasks, and model
// answers back into the shapes the next stage reads. The prompts, schemas and
// parsing rules come from the board's shared modules; nothing here calls a model.

import {
  COMPRESS_SYSTEM,
  MAX_CHOICE_HEADER_CHARS,
  MAX_FOLLOW_UP_QUESTIONS,
  MAX_QUESTION_CHOICES,
  MAX_REVIEWERS,
  REVIEWER_BY_ID,
  REVIEWER_PREAMBLE,
  REVIEW_SCHEMA,
  SPECIALIST_IDS,
  SPECIALIST_PROMPTS,
  VERDICT_SYSTEM,
  STRICT_VERDICTS,
  settleVerdict,
  answersScreenUserContent,
  buildEnhanceOrchestratorInput,
  buildVerdictInput,
  enhanceOrchestratorBudget,
  enhanceOrchestratorSystem,
  applySecurityGate,
  mergeUnresolvedAssumptions,
  normalizeSpecialists,
  normalizeBrief,
  parseJsonObject,
  parseModelJson,
  parseObject,
  repairJson,
  postProcess,
  renderPrompt,
  SYNTH_PROMPT,
  buildSynthesisMessage,
  validateSynthesisInput,
  IDEATION_PROMPT,
  buildIdeationMessage,
  normalizeIdeation,
  postProcessIdeation,
  renderIdeation,
  type IdeationReport,
  recoverReview,
  refusedReview,
  reviewerUserContent,
  closeReviewers,
  selectBoard,
  DEFAULT_TIER,
  tierCaps,
  specialistUserContent,
  type BoardMember,
  type BoardSelection,
  type CodingBrief,
  type Readiness,
  type ReviewTier,
  type SpecialistId,
  type SynthesisInput,
} from "./board.ts";
import { oneLine, redact } from "./redact.ts";
import type { ModelTask } from "../providers/types.ts";
import type { CustomReviewer } from "../storage/agents-store.ts";

export interface Clarification {
  question: string;
  answer: string;
  /** Set when the person picked one of the question's choices: its number, from 1. The answer is then that choice's text. */
  pick?: number;
}

export type EnhanceStage = "initial" | "further";

// ─── Enhancement ────────────────────────────────────────────────────────

export function compressTask(id: string, text: string): ModelTask {
  return { id, role: "compress", usageType: "compress", system: COMPRESS_SYSTEM, user: text };
}

export function specialistTask(stage: EnhanceStage, sid: SpecialistId, input: string): ModelTask {
  return {
    id: `enhance-${stage}-${sid}`,
    role: "enhance_specialist",
    usageType: "agent",
    system: SPECIALIST_PROMPTS[sid],
    user: specialistUserContent(input),
  };
}

/**
 * The safety screen of the person's answers: the instructions, the model and
 * the parsing of the idea's screen, over the answers alone. Its id must end in
 * "prompt_security": resolve() in pipeline.ts goes by that ending when it
 * refuses a stored screen result that has no raw answer behind it.
 */
export function answersScreenTask(clarifications: Clarification[]): ModelTask {
  return {
    id: "enhance-answers-prompt_security",
    role: "enhance_specialist",
    usageType: "agent",
    system: SPECIALIST_PROMPTS.prompt_security,
    user: answersScreenUserContent(clarifications),
  };
}

export function ingestSpecialist(raw: string, stopReason: string): Record<string, unknown> {
  return parseModelJson(raw, stopReason);
}

const SECURITY_LEVELS = new Set(["clean", "caution", "blocked"]);

/** Whether the safety screen's answer says how it judged the input. Without a level the shared rules treat it as "no result". */
export function screenHasLevel(o: Record<string, unknown>): boolean {
  return typeof o.overall_security_level === "string" && SECURITY_LEVELS.has(o.overall_security_level);
}

/**
 * A specialist's analysis, or a reason to ask again. A refusal is final (a
 * declined safety screen counts as "caution"). An answer with no JSON object
 * in it is asked for again, and so is a safety screen without its level: the
 * level is the last field, so that is also what a cut-off screen looks like.
 * A harness model that answered in prose usually gets it right when told.
 */
export function ingestSpecialistAnswer(sid: SpecialistId, raw: string, stopReason: string): Ingested<Record<string, unknown>> {
  const o = ingestSpecialist(raw, stopReason);
  if (stopReason === "refusal") return { ok: o };
  // The parser's own flags (_truncated, _repaired) are the only keys of an answer it could not read.
  if (Object.keys(o).every((k) => k.startsWith("_"))) return { retry: "the answer was not a JSON object" };
  if (sid === "prompt_security" && !screenHasLevel(o)) {
    return { retry: 'the answer must be one complete JSON object whose "overall_security_level" is clean, caution or blocked' };
  }
  if (sid === "prompt_security") {
    // The screen decides whether the idea goes on, so a damaged answer is asked for again while tries remain:
    // two objects in one reply (which one is the answer is a guess), or a cut-off one.
    if (o._repaired === true || o._truncated === true) return { retry: "the answer must be one complete JSON object, and nothing else" };
    // The shared rules only block on a block that gives its reasons; without them it would count as "caution".
    const flags = o.hard_flags;
    const reasons = Array.isArray(flags) && flags.length > 0 && flags.every((f) => typeof f === "string" && f.trim() !== "");
    if (o.overall_security_level === "blocked" && !reasons) {
      return { retry: 'a "blocked" result must give its reasons in "hard_flags", as a list of one or more strings' };
    }
  }
  return { ok: o };
}

/** What is kept of a specialist answer that was never accepted: whatever can be read from it, marked incomplete. */
export function recoveredSpecialist(raw: string): Record<string, unknown> {
  return { ...ingestSpecialist(raw, ""), _truncated: true };
}

export function enhanceOrchestratorTask(
  stage: EnhanceStage,
  original: string,
  specialists: Partial<Record<SpecialistId, Record<string, unknown>>>,
  clarifications: Clarification[],
): ModelTask {
  return {
    id: `enhance-${stage}-orchestrator`,
    role: "enhance_orchestrator",
    usageType: "orch",
    system: enhanceOrchestratorSystem(stage),
    user: buildEnhanceOrchestratorInput({
      input: original,
      specialists: normalizeSpecialists(specialists),
      clarifications: stage === "further" ? clarifications : [],
    }),
    maxTokens: enhanceOrchestratorBudget(original.length),
  };
}

/** One likely answer to a follow-up question: a short label, and a sentence on what that answer leads to. */
export interface QuestionChoice {
  label: string;
  description: string;
}

/** The choices the first pass gave for one of its questions. `question` is that question's text, as followUpQuestions() keeps it. */
export interface FollowUpChoices {
  question: string;
  header: string;
  choices: QuestionChoice[];
}

/** What a command shows with one question: a short header, and its choices or none for an open question. */
export interface QuestionChoices {
  header: string;
  choices: QuestionChoice[];
}

export interface EnhanceResult {
  enhancement_status: "enhanced" | "partial" | "blocked";
  refined_prompt: string;
  follow_up_questions: string[];
  /** Only the questions that have choices, in the order of the questions. The first choice of each is the suggestion. */
  follow_up_choices: FollowUpChoices[];
  changes_made: string[];
  security_flags: string[];
  overall_security_level: "clean" | "caution" | "blocked";
  inferred_intent: string;
  unresolved_assumptions: string[];
}

function strs(v: unknown, max = 20): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((s) => s.trim()).slice(0, max) : [];
}

/**
 * The longest a follow-up question is kept. The second pass of the refine step
 * and the brief's input check both cut a question at this length, so one that
 * is stored whole is also read whole.
 */
const MAX_QUESTION_CHARS = 600;

/**
 * The follow-up questions in an orchestrator's answer, whether it just arrived
 * or is read back from a run folder. A question is model text that is printed
 * to a terminal and stored, so each becomes one short line. Every place that
 * produces the list goes through here: an answer is matched to its question by
 * the question's exact text, and two ways of cleaning it would break the match.
 */
export function followUpQuestions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  // oneLine() adds a mark where it cuts, so it gets one character less than the limit.
  return value.map((q) => oneLine(q, MAX_QUESTION_CHARS - 1)).filter(Boolean).slice(0, MAX_FOLLOW_UP_QUESTIONS);
}

const MAX_CHOICE_LABEL_CHARS = 60;
const MAX_CHOICE_DESCRIPTION_CHARS = 200;
/**
 * A choice is shown to be picked, on some hosts as a card or in a message that
 * renders Markdown: a link in it could be followed before anyone checked it.
 * This finds what renders as a link: a scheme with a slash after it, a
 * scheme-relative //host, www., mailto: and the Markdown form ](. A bare
 * domain name is not counted, as in the brief (LINK_RE and BARE_DOMAIN_RE in
 * src/board/synthesis.ts): a library's name can look the same.
 */
const LINK_IN_CHOICE = /[a-z][a-z0-9+.-]*:\/|(?<![\w:/])\/\/[a-z0-9]|\bwww\.|\bmailto:|\]\(/i;

/**
 * One field of a choice as it is printed and stored: one line, with a key in
 * it masked. The run folder stores every text masked, so the masking happens
 * here, before two labels are compared: the list a command prints and the list
 * a pick is read against are then the same list.
 */
function choiceText(value: unknown, max: number): string {
  return oneLine(typeof value === "string" ? redact(value) : value, max);
}

/**
 * The choices of one question, or none when the question is to be asked open.
 * They are model text, or text read back from a run folder, so each is rebuilt
 * field by field as one line. A choice that cannot be shown safely is left
 * out: one with no label, with a link, with a label another choice has, or
 * with a label too long to tell apart at a glance (a label is not cut, because
 * the cut end could be the part that differs). The first choice is the
 * suggestion, so when it is the one left out the question is open: the next
 * choice would otherwise be shown as suggested, which no model said.
 */
function cleanChoices(value: unknown): QuestionChoice[] {
  if (!Array.isArray(value)) return [];
  const kept: QuestionChoice[] = [];
  const labels = new Set<string>();
  for (const [i, item] of value.entries()) {
    const c = item as { label?: unknown; description?: unknown } | null;
    // oneLine() marks a cut with one more character, so a label over the limit is longer than the limit here and fails the check below.
    const label = choiceText(c?.label, MAX_CHOICE_LABEL_CHARS);
    const description = choiceText(c?.description, MAX_CHOICE_DESCRIPTION_CHARS - 1);
    const usable = label !== "" && label.length <= MAX_CHOICE_LABEL_CHARS && !labels.has(label.toLowerCase()) && !LINK_IN_CHOICE.test(label) && !LINK_IN_CHOICE.test(description);
    if (!usable && i === 0) return [];
    if (!usable) continue;
    labels.add(label.toLowerCase());
    kept.push({ label, description });
    if (kept.length === MAX_QUESTION_CHOICES) break;
  }
  return kept.length >= 2 ? kept : [];
}

/**
 * The choices in an orchestrator's answer, whether it just arrived or is read
 * back from a run folder, for the questions followUpQuestions() keeps from the
 * same answer. An entry names its question by the question's own text, cleaned
 * as the question is: a model copies a sentence more reliably than it counts a
 * place in a list, and an entry that names no kept question is left out, where
 * a number that is off by one would put the choices under another question.
 * Nothing here fails the step: an entry that is not a usable list of choices
 * for a kept question is left out, and its question is asked open.
 */
export function followUpChoices(questions: unknown, choices: unknown): FollowUpChoices[] {
  const asked = followUpQuestions(questions);
  const out: FollowUpChoices[] = [];
  for (const item of Array.isArray(choices) ? choices : []) {
    const entry = item as { question?: unknown; header?: unknown; choices?: unknown } | null;
    const question = oneLine(entry?.question, MAX_QUESTION_CHARS - 1);
    if (!question || !asked.includes(question) || out.some((o) => o.question === question)) continue;
    const kept = cleanChoices(entry?.choices);
    if (kept.length === 0) continue;
    // Like a label, a header that does not fit is not cut: the command then shows the question's number instead.
    const header = choiceText(entry?.header, MAX_CHOICE_HEADER_CHARS);
    out.push({ question, header: header.length <= MAX_CHOICE_HEADER_CHARS && !LINK_IN_CHOICE.test(header) ? header : "", choices: kept });
  }
  return out.sort((a, b) => asked.indexOf(a.question) - asked.indexOf(b.question));
}

/** One entry per question, in order, for a command to print. A header the model did not give is the question's number, in fixed words. */
export function questionChoices(result: Pick<EnhanceResult, "follow_up_questions" | "follow_up_choices">): QuestionChoices[] {
  return result.follow_up_questions.map((q, i) => {
    const given = result.follow_up_choices.find((c) => c.question === q);
    return { header: given?.header || `Question ${i + 1}`, choices: given?.choices ?? [] };
  });
}

/** The answer a pick stands for: what the person read and chose, in one line. */
export function choiceAnswer(choice: QuestionChoice): string {
  return choice.description ? `${choice.label}: ${choice.description}` : choice.label;
}

export type Ingested<T> = { ok: T } | { retry: string };

/** What the safety screen alone decides, before the orchestrator runs: a block with its reasons, or null. */
export function screenBlock(specialists: Partial<Record<SpecialistId, Record<string, unknown>>>): EnhanceResult | null {
  const gated = applySecurityGate({ enhancement_status: "enhanced", security_flags: [] }, normalizeSpecialists(specialists));
  if (gated.enhancement_status !== "blocked") return null;
  return {
    enhancement_status: "blocked",
    refined_prompt: "",
    follow_up_questions: [],
    follow_up_choices: [],
    changes_made: [],
    security_flags: strs(gated.security_flags),
    overall_security_level: "blocked",
    inferred_intent: "",
    unresolved_assumptions: [],
  };
}

/**
 * The refine step of a tier that runs the safety screen alone: no rewrite, no
 * questions, the idea is reviewed as written. The level and the flags are the
 * screen's, through the same gate as a full pass, so a screen that failed,
 * declined or was cut off counts as "caution", never "clean". Call it after
 * screenBlock() said the screen does not block.
 */
export function screenOnlyResult(specialists: Partial<Record<SpecialistId, Record<string, unknown>>>): EnhanceResult {
  const gated = applySecurityGate({ enhancement_status: "partial", security_flags: [] }, normalizeSpecialists({ prompt_security: specialists.prompt_security ?? {} }));
  const level = gated.overall_security_level;
  return {
    enhancement_status: "partial",
    refined_prompt: "",
    follow_up_questions: [],
    follow_up_choices: [],
    changes_made: [],
    security_flags: strs(gated.security_flags),
    overall_security_level: level === "clean" || level === "caution" || level === "blocked" ? level : "caution",
    inferred_intent: "",
    unresolved_assumptions: [],
  };
}

/**
 * The orchestrator's answer, after the security gate the hosted function also
 * applies in code: the level is the stricter of the orchestrator's and the
 * safety screen's, and a blocked screen blocks the result whatever the
 * orchestrator wrote.
 */
export function ingestEnhanceOrchestrator(
  raw: string,
  stopReason: string,
  specialists: Partial<Record<SpecialistId, Record<string, unknown>>> = {},
): Ingested<EnhanceResult> {
  if (stopReason === "refusal") return { retry: "the model declined to answer (refusal)" };
  const parsed = parseObject(raw);
  if (!parsed) return { retry: "the answer was not one JSON object" };
  // Two different objects in one reply (an example before the answer): which one is the answer is a guess, so ask again.
  if (parseModelJson(raw, "")._repaired === true) return { retry: "the answer must be one complete JSON object, and nothing else" };
  const normalized = normalizeSpecialists(specialists);
  const o = applySecurityGate(parsed, normalized);
  const status = o.enhancement_status;
  if (status !== "enhanced" && status !== "partial" && status !== "blocked") {
    return { retry: 'enhancement_status must be "enhanced", "partial" or "blocked"' };
  }
  const refined = typeof o.refined_prompt === "string" ? o.refined_prompt.trim() : "";
  if (status !== "blocked" && !refined) return { retry: "refined_prompt is empty" };
  if (stopReason === "max_tokens") return { retry: "the answer was cut off at the output cap" };
  const level = o.overall_security_level;
  return {
    ok: {
      enhancement_status: status,
      refined_prompt: refined,
      follow_up_questions: followUpQuestions(o.follow_up_questions),
      follow_up_choices: followUpChoices(o.follow_up_questions, o.follow_up_choices),
      changes_made: strs(o.changes_made),
      security_flags: strs(o.security_flags),
      overall_security_level: level === "clean" || level === "caution" || level === "blocked" ? level : "caution",
      inferred_intent: typeof o.inferred_intent === "string" ? o.inferred_intent.trim() : "",
      // The orchestrator's list, or the Intent Analyst's when it gave none (as the hosted function does).
      unresolved_assumptions: mergeUnresolvedAssumptions(o, normalized),
    },
  };
}

export { SPECIALIST_IDS };

// ─── Board ──────────────────────────────────────────────────────────────

export interface BoardPick extends BoardSelection {
  /** Reviewers the person added with --include. */
  added: string[];
  /** Ids the person asked to include that do not exist. */
  unknown_includes: string[];
}

export class BoardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BoardError";
  }
}

/** selectBoard() plus reviewers the person forces on. The board never exceeds MAX_REVIEWERS. */
export function pickBoard(text: string, custom: CustomReviewer[], exclude: string[], include: string[], tier: ReviewTier = DEFAULT_TIER): BoardPick {
  const selection = selectBoard({
    text,
    custom_agents: custom.map((c) => ({ id: c.id, name: c.name, tags: c.tags })),
    excluded: exclude,
    // The tier sets how many seats the text fills. A reviewer the person adds by name still gets a seat, up to MAX_REVIEWERS.
    caps: tierCaps(tier),
  });
  const members: BoardMember[] = [...selection.members];
  const added: string[] = [];
  const unknown: string[] = [];
  const customById = new Map(custom.map((c) => [c.id, c]));
  for (const id of include) {
    const at = members.findIndex((m) => m.id === id);
    if (at >= 0) {
      // Already seated by its triggers: asking for it by name must still protect it from being dropped below.
      const seated = members[at] as BoardMember;
      if (!seated.pinned) {
        members[at] = { ...seated, pinned: true, reason: "Added by you" };
        added.push(id);
      }
      continue;
    }
    const builtin = REVIEWER_BY_ID.get(id);
    const c = customById.get(id);
    if (!builtin && !c) {
      unknown.push(id);
      continue;
    }
    members.push({
      id,
      name: builtin?.name ?? c?.name ?? id,
      tags: [...(builtin?.tags ?? c?.tags ?? [])],
      confidence: 1,
      reason: "Added by you",
      pinned: true,
      custom: !builtin,
      score: 0,
    });
    added.push(id);
  }
  // Make room for added reviewers by dropping the lowest-scoring triggered ones.
  while (members.length > MAX_REVIEWERS) {
    let drop = -1;
    for (let i = members.length - 1; i >= 0; i--) {
      const m = members[i] as BoardMember;
      if (!m.pinned && (drop === -1 || m.score < (members[drop] as BoardMember).score)) drop = i;
    }
    if (drop === -1) throw new BoardError(`A board holds at most ${MAX_REVIEWERS} reviewers; you asked for ${members.length} that are always on or added.`);
    members.splice(drop, 1);
  }
  return { ...selection, members, added, unknown_includes: unknown };
}

// ─── Coverage hint (free, no model call, nothing stored) ────────────────────
// Says when a request of real length seated no specialist, so a field the
// roster does not cover is noticed. It reports on the board and never changes
// it; it names no field (that would take a model) and prints no command with
// a flag. Design and its limits: design/recommending-reviewers.md.

/** A request shorter than both of these is a one-liner, not a gap in the roster. Guesses, not measured. */
export const COVERAGE_HINT_MIN_WORDS = 40;
/** For text written without spaces between words. */
export const COVERAGE_HINT_MIN_CHARS = 300;

export const COVERAGE_HINT =
  "No specialist reviewer matched this request, so only the always-on reviewers read it. " +
  "If it is about a field the board has no reviewer for, you can add one of your own (a short Markdown file; see the reviewer reference) and run it again.";

/**
 * True when the board holds only always-on built-in reviewers although the
 * request is long enough to say what it is about, and the person did not
 * shape the board themselves (an added reviewer, or a specialist left off).
 */
export function noSpecialistMatched(request: string, board: Pick<BoardSelection, "members">, exclude: readonly string[]): boolean {
  const alwaysOn = (id: string) => REVIEWER_BY_ID.get(id)?.default_on === true;
  if (!board.members.every((m) => !m.custom && alwaysOn(m.id))) return false;
  if (!exclude.every(alwaysOn)) return false;
  const text = typeof request === "string" ? request.trim() : "";
  return text.split(/\s+/).filter(Boolean).length >= COVERAGE_HINT_MIN_WORDS || text.length >= COVERAGE_HINT_MIN_CHARS;
}

/** How many close reviewers the second line names. */
export const COVERAGE_CLOSE_MAX = 3;

/**
 * The second line of the hint: built-in reviewers that found one word of
 * theirs in the request, which is one short of a seat. Only when the first
 * line applies. Names and ids come from this build, never from the request;
 * no command, no flag. Undefined when nobody came close.
 */
export function closeReviewersHint(request: string, board: Pick<BoardSelection, "members">, exclude: readonly string[]): string | undefined {
  if (!noSpecialistMatched(request, board, exclude)) return undefined;
  const close = closeReviewers(request, exclude).slice(0, COVERAGE_CLOSE_MAX);
  if (!close.length) return undefined;
  return `Built-in reviewers that came closest, each one matching word short of a seat: ${close.map((r) => `${r.name} (${r.id})`).join(", ")}. ` +
    "If one of them fits, ask for it by its id and run it again.";
}

// ─── Review ─────────────────────────────────────────────────────────────

export function reviewerSystemPrompt(member: Pick<BoardMember, "id" | "custom">, custom?: CustomReviewer): string {
  const own = member.custom ? custom?.system_prompt : REVIEWER_BY_ID.get(member.id)?.system_prompt;
  if (!own) throw new BoardError(`No instructions found for reviewer "${member.id}"`);
  return `${REVIEWER_PREAMBLE}\n${own}`;
}

/** Task ids for reviewers have their own prefix, so no reviewer id can match another task's id (for example the summary task, review-compress). */
export function reviewerTaskId(reviewerId: string): string {
  return `reviewer-${reviewerId}`;
}

export function reviewerTask(member: BoardMember, reviewInput: string, originalIdea: string | undefined, custom?: CustomReviewer): ModelTask {
  return {
    id: reviewerTaskId(member.id),
    role: "reviewer",
    usageType: "agent",
    system: reviewerSystemPrompt(member, custom),
    user: reviewerUserContent(member.id, reviewInput, originalIdea),
    jsonSchema: REVIEW_SCHEMA as unknown as Record<string, unknown>,
  };
}

export function ingestReview(raw: string, stopReason: string): Record<string, unknown> {
  return parseModelJson(raw, stopReason, { recover: recoverReview, refused: refusedReview });
}

/** What is left of an answer that never parsed: the fields a pattern can find, tagged incomplete. */
export function recoveredReview(raw: string): Record<string, unknown> {
  return ingestReview(raw, "");
}

/**
 * A review, or a reason to ask once more. A refusal is final (it becomes the
 * refused placeholder), and JSON that can be parsed or repaired is accepted as
 * the web app accepts it. Only an answer with no JSON object in it at all is
 * sent back: a harness model that wrote prose usually gets it right when told.
 */
export function ingestReviewAnswer(raw: string, stopReason: string): Ingested<Record<string, unknown>> {
  if (stopReason === "refusal" || stopReason === "max_tokens") return { ok: ingestReview(raw, stopReason) };
  if (!raw.trim()) return { retry: "the answer was empty" };
  if (parseObject(raw)) return { ok: ingestReview(raw, stopReason) };
  const start = raw.indexOf("{");
  if (start >= 0 && repairJson(raw.slice(start))) return { ok: ingestReview(raw, stopReason) };
  return { retry: "the answer was not a JSON object with concern_level, summary, findings, recommendation and questions" };
}

export function verdictTask(request: string, reviews: Array<{ name: string; result: Record<string, unknown>; custom?: boolean }>): ModelTask {
  return { id: "verdict", role: "verdict", usageType: "orch", system: VERDICT_SYSTEM, user: buildVerdictInput(request, reviews) };
}

const VERDICTS = new Set(["approve", "approve_with_conditions", "defer", "reject"]);

/**
 * A verdict, or a reason to ask again. A refusal is final: synthesis runs
 * without a verdict. A verdict that was cut off, had to be repaired or came
 * with a second object next to it is not accepted (half a ruling can read as
 * the opposite of the whole one), so it is asked for again.
 */
export function ingestVerdict(raw: string, stopReason: string): Ingested<Record<string, unknown> | null> {
  if (stopReason === "refusal") return { ok: null };
  if (stopReason === "max_tokens") return { retry: "the verdict was cut off at the output cap; write a shorter one" };
  const o = parseModelJson(raw, stopReason, { recover: recoverReview });
  if (o._truncated || o._repaired || typeof o.verdict !== "string" || !VERDICTS.has(o.verdict)) {
    return { retry: 'the answer must be one complete JSON object, and nothing else, whose "verdict" is approve, approve_with_conditions, defer or reject' };
  }
  return { ok: o };
}

/**
 * What a verdict that never arrived whole still settles, by the rule the
 * hosted function uses (settleVerdict): never an approval, but a ruling of
 * reject, defer or approve_with_conditions, or an explicit "do not proceed",
 * is kept with its incomplete flag, because it can only make the brief
 * stricter. Null when the answer holds neither.
 */
export function salvageVerdict(rejected: string): Record<string, unknown> | null {
  // "max_tokens" marks it incomplete whatever its shape: every answer that reaches here was rejected.
  const settled = settleVerdict(parseModelJson(rejected, "max_tokens", { recover: recoverReview }));
  const strict = typeof settled.verdict === "string" && STRICT_VERDICTS.has(settled.verdict);
  return strict || settled.approved_to_proceed === false ? settled : null;
}

// ─── Synthesis: one brief for a coding agent ────────────────────────────

/** The request body the hosted function accepts, built from a run, so both paths share one validator and its limits. */
export interface SynthesisBody {
  original_input: string;
  final_prompt: string;
  clarifications: Clarification[];
  enhancement: { inferred_intent: string; changes_made: string[]; security_flags: string[]; unresolved_assumptions: string[] } | null;
  agent_reviews: Array<{ id: string; name: string; custom: boolean; result: Record<string, unknown> }>;
  verdict: Record<string, unknown> | null;
}

export function synthesisInput(body: SynthesisBody): Ingested<SynthesisInput> {
  const checked = validateSynthesisInput(body as unknown as Record<string, unknown>);
  if ("error" in checked) return { retry: checked.error };
  return { ok: checked.input };
}

export function synthesisTask(input: SynthesisInput): ModelTask {
  return { id: "synthesis", role: "synthesis", usageType: "synthesis", system: SYNTH_PROMPT, user: buildSynthesisMessage(input) };
}

export function ingestBrief(raw: string, stopReason: string): Ingested<CodingBrief> | { fatal: string } {
  if (stopReason === "refusal") return { fatal: "The model declined to write this brief (refusal). Trying again asks it once more; if it keeps declining, rephrase the idea and start a new run." };
  if (stopReason === "max_tokens") return { retry: "the brief ran past the output limit before it was finished" };
  const parsed = parseJsonObject(raw);
  if (parsed === undefined) return { retry: "the brief was not valid JSON" };
  const brief = normalizeBrief(parsed);
  if (!brief) return { retry: "the brief had no goal or no requirements" };
  return { ok: brief };
}

export interface FinishedPrompt {
  brief: CodingBrief;
  prompt: string;
  readiness: Readiness;
  raisedFrom: Readiness | null;
  warnings: string[];
}

/** Code, not the model, writes the final Markdown: postProcess filters, then renderPrompt adds the fixed rules. */
export function finishPrompt(rawBrief: CodingBrief, input: SynthesisInput): FinishedPrompt {
  const processed = postProcess(rawBrief, input);
  const brief = processed.brief;
  const prompt = renderPrompt(brief, input.reviews, input.verdict, processed.raisedFrom);
  const names = new Map(input.reviews.map((r) => [r.id, r.name]));
  const warnings = [...processed.warnings];
  if (brief.discarded_input.length) {
    const from = [...new Set(brief.discarded_input.map((d) => names.get(d.source) ?? d.source).filter(Boolean))];
    warnings.push(
      `Left out ${brief.discarded_input.length} instruction(s) embedded in the input` +
        (from.length ? ` (from ${from.join(", ")})` : "") + ". Details are at the end of the prompt.",
    );
  }
  const partial = input.reviews.filter((r) => r.partial).map((r) => r.name);
  if (partial.length) warnings.push(`Built from incomplete reviews: ${partial.join(", ")}.`);
  return { brief, prompt, readiness: brief.readiness, raisedFrom: processed.raisedFrom, warnings };
}

// ─── The other ending: an ideation report for the person ────────────────

/** Same input as the brief, another answer. Its own task id, so a run folder can hold both endings. */
export function ideationTask(input: SynthesisInput): ModelTask {
  return { id: "ideation", role: "ideation", usageType: "synthesis", system: IDEATION_PROMPT, user: buildIdeationMessage(input) };
}

export function ingestIdeation(raw: string, stopReason: string): Ingested<IdeationReport> | { fatal: string } {
  if (stopReason === "refusal") return { fatal: "The model declined to write this report (refusal). Trying again asks it once more; if it keeps declining, rephrase the idea and start a new run." };
  if (stopReason === "max_tokens") return { retry: "the report ran past the output limit before it was finished; write a shorter one" };
  const parsed = parseJsonObject(raw);
  if (parsed === undefined) return { retry: "the report was not valid JSON" };
  const report = normalizeIdeation(parsed);
  if (!report) return { retry: 'the report needs "standing" and at least one entry in "directions", each with "name" and "what"' };
  return { ok: report };
}

export interface FinishedIdeation {
  report: IdeationReport;
  text: string;
  warnings: string[];
}

/** Code, not the model, writes the Markdown: the brief's filters, then the fixed header and footer. */
export function finishIdeation(raw: IdeationReport, input: SynthesisInput): FinishedIdeation {
  const processed = postProcessIdeation(raw, input);
  const report = processed.report;
  const names = new Map(input.reviews.map((r) => [r.id, r.name]));
  const warnings = [...processed.warnings];
  if (report.discarded_input.length) {
    const from = [...new Set(report.discarded_input.map((d) => names.get(d.source) ?? d.source).filter(Boolean))];
    warnings.push(
      `Left out ${report.discarded_input.length} instruction(s) embedded in the input` +
        (from.length ? ` (from ${from.join(", ")})` : "") + ". Details are at the end of the report.",
    );
  }
  const partial = input.reviews.filter((r) => r.partial).map((r) => r.name);
  if (partial.length) warnings.push(`Built from incomplete reviews: ${partial.join(", ")}.`);
  return { report, text: renderIdeation(report, input.reviews, input.verdict), warnings };
}

/**
 * Said once, in the warnings of a coding prompt the board held back. Fixed text: it names the flag and
 * never the run, carries nothing from the request, and is never part of prompt.md. The tool does not
 * pick the ending; the person does.
 */
export const IDEATION_HINT =
  "The board held this idea back, so the coding prompt is blocked or investigation only. If the idea is too early to build, " +
  "the same reviews can be written up as an ideation report instead (directions, what to decide first, a request for the next round): regenerate the run with --outcome ideation.";

export function heldBack(readiness: string): boolean {
  return readiness === "blocked" || readiness === "investigation_only";
}
