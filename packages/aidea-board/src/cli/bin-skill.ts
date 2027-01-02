// Entry point for the copy that ships inside the skill folder. It has no model
// client and no reader for the user's config file: the coding agent running
// the skill supplies the model, so this script never reads an API key and
// makes no network connections.
import { cmdContinueHarness, cmdRegenerateHarness, startHarnessIdea } from "./commands-harness.ts";
import { dispatch, report } from "./main.ts";
import { VERSION } from "./version.ts";

const SKILL_HELP = `AIDEA (skill build) ${VERSION}

Runs the review board inside a coding agent. This build calls no model and
reads no key: the agent answers each task file with its own model.

  start [--title "a few words"] [--file idea.md] [--tier quick|standard|deep|auto]
        [--no-enhance] [--no-ask] [--include ids] [--exclude ids]
        [--project-agents] [--runs-dir DIR] [--outcome prompt|ideation]
                                                Create a run; prints the first step as JSON
                                                --tier: how much review (default standard).
                                                quick: safety screen only, 5 reviewers.
                                                deep: a full board of 7. auto: picked from
                                                the idea's text, no model call
                                                --outcome ideation ends in a report for the
                                                person (directions, what to decide first)
                                                instead of a coding prompt
  next <run> [--project-agents] [--no-enhance]  Read written answers; prints the next step
  answer <run> --file answers.json | --skip     Record the person's answers to the questions: a JSON
                                                array with one entry per question (the number of the
                                                choice they picked, a string with their own words, or
                                                "" for a question they skipped)
  retry <run> [--project-agents] [--no-enhance] Give the unfinished steps of a failed run fresh tries
  regenerate <run> [--outcome prompt|ideation]  Write the run's ending again from the same reviews,
                                                or its other ending (one task, no new reviews; a run
                                                whose answers were never screened gets that screen first)
  continue <run> [--direction N] [--note "..."] [--outcome ...] [--tier ...] [--title "..."]
                                                Another round: a new run from a finished one. Starts
                                                from the report's "Run this next" request, or from
                                                direction N of the report, plus the person's note
  board "<idea>" [--tier ...]                   Preview the tier and which reviewers would sit
  agents list | show <id> | add <file.md> | remove <id> | path
  runs list | show <run>
  schedule --file idea.md [--title "a few words"] [--runs-dir DIR] [--json]
                                                Save an ideation idea for this workspace; calls no
                                                model. Prints the command that starts it (--json:
                                                status "scheduled", id, dir, start_command)
  schedule list [--runs-dir DIR] [--json]       Saved ideation schedules, in this workspace or in
                                                that runs folder
  schedule start <id> [start flags]             Start that saved idea as an ideation run; prints JSON
                                                (<id> from schedule list, or "last"; the flags of
                                                start without --file). Refused with exit 2 while
                                                the run it last started is unfinished
  doctor

<run> is a run folder, its id, or "last". Runs live in ./.aidea-board/runs/,
in a folder named by the date and --title (two to four words for the idea).
start, next, answer, retry, regenerate, continue and schedule start print one JSON
object, also when they exit 1 (failed) or 4 (blocked); the commands in it carry
the flags the run needs, and a failed step has retry_command only when a retry
can help. board, agents, runs, schedule, schedule list and doctor print plain text
(schedule and schedule list print JSON when given --json).
`;

dispatch(process.argv.slice(2), { help: SKILL_HELP, regenerate: cmdRegenerateHarness, continue: cmdContinueHarness, scheduleStart: startHarnessIdea }).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    process.exitCode = report(e);
  },
);
