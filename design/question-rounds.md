# Design: question rounds and answer cards

Status: slice 1 is built (`MAX_FOLLOW_UP_QUESTIONS` and the prompts in `packages/aidea-board/src/board/enhance.ts`, the answers screen in `packages/aidea-board/src/run/pipeline.ts`). Slice 2 is built too: the first pass is asked for choices in `enhance.ts`, `packages/aidea-board/src/core/stages.ts` reads them, the commands print them as `question_choices`, and `skills/aidea/SKILL.md` says how a coding agent asks with them. Slices 3 to 5 are design only. The maintainer approved this design and slice 1 on 2027-01-02, with the safety screen reading the answers. The check in [eval/question-step/](../eval/question-step/RESULTS.md) found that slice 1 brings out more deciding facts than the step it replaced (4.2 against 3.5 of 6, which is exactly its pass mark) and fewer than a plain writer allowed the same eight questions (4.9). A variant that gave the questions to one writer with that plain wording was then built and counted in [eval/question-step-2/](../eval/question-step-2/RESULTS.md). It showed no gain over slice 1 (4.85 against 4.69 of 6, where its pass mark asked for 0.4 more), so it was not merged and slice 1 stands.

## The problem

The [second measurement](../eval/board-vs-plain-2/RESULTS.md) put the board's prompt 21 points behind a plain one on changes to existing software. About half of the lost checks came from questions: the board's three questions brought out 22 of 60 deciding facts and the plain writer's three brought out 37. Counted afterwards, the board asked the person for about five decisions per idea and the plain writer for about nine, and both found about the same number of facts for each decision they asked for. The board asked too little.

The other half was work the prompt held back. Nothing here touches that, so the board should be expected to stay behind a plain prompt after slice 1.

## What a person does

| Moment | Before | After |
|---|---|---|
| Questions before the board | Up to three, as plain text, with several decisions packed into each. The quick tier asks none | Up to eight, one decision each (slice 1). Later, up to four follow-ups (slice 3) |
| Answering in the skill | The coding agent pastes the questions in one message and the person types | A card per question where the host has one, with two or three choices. Otherwise a numbered list. Typing always works (slice 2) |
| Answering in the CLI | One free-text prompt per question. With no terminal, nothing is asked | The same list with lettered choices: a letter, or the person's own words (slice 2) |
| Checking the tool understood | The refined request is shown with the questions | A playback card: go, or change something (slice 3) |
| Start building, retry, another round | The coding agent asks in a sentence | A card with fixed choices (slice 3) |
| Tier and ending | Set when the run starts | Unchanged. The tool never asks for them, so they get no card |

A question round is one set of questions inside a run. It is not the "another round" of `AGENTS.md`, which is a continued run and which only the person starts.

## What was taken from two skills

The way of asking comes from Grill-Me (Matt Pocock's skills) and a little from Brainstorming (Superpowers). Both are MIT licensed, and no wording was copied from either. Most of Brainstorming stays out, because it is a live conversation toward a design and a run here ends in one prompt.

| Step | From | Verdict | Reason |
|---|---|---|---|
| Map the decisions as a tree | Grill-Me | In | The question writer works out the open decisions and which depend on which. Only decisions that are ready get asked |
| Ask every ready question in one round | Grill-Me | In, with a limit | Eight, then four. An unasked decision is listed in the prompt as an unconfirmed assumption |
| Recommend an answer for each | Grill-Me | In (slice 2) | It is the first choice, marked as suggested. Never for another round or a direction |
| Word each question so "yes" accepts | Grill-Me | In another form | One tap or one letter on the first choice accepts the suggestion |
| Stop when the person confirms | Grill-Me | In (slice 3) | The playback card |
| Look up facts yourself | Grill-Me | Out for now | It would put repository text in front of the board (slice 5) |
| Keep asking with no limit | Grill-Me | Out | A run has to end |
| Prefer choices | Brainstorming | In (slice 2) | |
| Open questions before choices | Brainstorming | In part | A question with no clear alternatives stays open and gets no choices |
| One question at a time | Brainstorming | Out | See below |
| Explore the current project | Brainstorming | Out for now | The same decision as looking up facts |
| Two or three approaches with a recommendation | Brainstorming | Already there | The ideation ending lists directions. Which one to take stays the person's choice, unmarked |
| Write the design down, wait for approval before building | Brainstorming | Already there | `prompt.md` or `ideation.md`, and `SKILL.md` asks before building |
| Design in sections, visual companion, plan hand-off | Brainstorming | Out | They belong to the coding agent that executes the prompt |

**Whole rounds, not one question at a time.** Asking less is what lost, and one question at a time asks less for the same patience. Each extra round in the skill also costs the person a turn. Dependencies are handled the way Grill-Me does it: a question that waits on another answer is held back, not asked. In slice 1 it is listed as an unconfirmed assumption; in slice 3 the follow-up set asks it.

## How questions are asked, answered and stored

The Agent Skills format gives a skill no way to request a card, so the script cannot draw one. Since slice 2 it prints each question with its choices, and `SKILL.md` tells the coding agent to use the host's own question tool. A host without one shows a numbered list. Every form takes typed words.

What the script prints. `questions` stays a list of strings, so an older `SKILL.md` keeps working, and the choices sit beside it, one entry per question in the same order. The first choice is the suggestion. A question with no choices is open: its entry has an empty list, and its header is the question's number.

```json
{
  "status": "questions",
  "questions": ["Should an export include archived orders?"],
  "question_choices": [
    {
      "header": "Archived",
      "choices": [
        {"label": "Leave them out", "description": "The export holds open orders only, as the screen does today."},
        {"label": "Include them", "description": "The export holds every order, with a column that marks the archived ones."}
      ]
    }
  ]
}
```

As a list, in the CLI and on any host without cards:

```text
1. Should an export include archived orders?
   a) Leave them out (suggested). The export holds open orders only, as the screen does today.
   b) Include them. The export holds every order, with a column that marks the archived ones.
   Type one letter to pick, or write your own answer in full. Enter skips.
```

| Host | What its question tool takes | What the skill does there |
|---|---|---|
| Claude Code | Up to four questions a call, two to four choices, a typed row always added | Cards, four at a time |
| Codex | Up to three questions, two or three choices, a typed row added. Plan mode only by default | Cards where the tool is there, otherwise the list |
| Gemini CLI, OpenCode, Copilot | Several questions with choices and a typed answer | Cards |
| Cline, Zed | One question with plain choices | The list |
| Cursor, Amp, Windsurf, goose | Not confirmed | The list |

These shapes were read from each host's documentation or source. Claude Code was run on 2027-01-02 (version 2.1.358, its terminal app, with the skill from the working tree): five questions came as cards in two calls, and three picks, one typed answer and one dismissed card were recorded as three numbers, a string and `""`. After the review changed how choices find their question, it was run a second time the same day on another idea: of eight questions the five with choices came as cards in two calls and the three without came as one plain message, and four picks, one typed answer, two answers in the person's own words and one skipped question were recorded as four numbers, three strings and `""`. No other host was run.

**Answered.** A pick goes into the answers file as a JSON number and typed words as a JSON string; `""` still means skipped. A build from before slice 2 refuses a number, so it refuses a pick and never misreads it. A number that is not one of the question's choices is refused as well, and so is a file with more entries than questions, whatever form its entries have. A pick is recorded as the choice's label and description in one line, which is the text the safety screen and the second pass then read. In the terminal one lone letter of the list is a pick, alone or as the list prints it (`b)`), and anything else is the person's own words, a number included. Words that point at a letter ("b, but only for admins") go on as typed, and no later step sees the list, so the terminal asks for an answer in full. An answer counts only when a person gave it: where a host answers on its own in an unattended mode or after a timeout, the coding agent writes `""` for that question. The skip command is for a person who would rather not answer at all. A skipped or unasked question goes into the prompt as open, and the suggestion is not attached to it.

**Stored.** Answers stay in the run folder's `enhance/answers.json`, with the pick recorded beside the text. The run format number stays 2, because fields are only added. Choices are text a model wrote, so each one is rebuilt field by field and printed as one line with control characters removed. A list of choices names its question by the question's own text, not by a number: a model that miscounts then loses the choices, where a number that is off by one would put them under another question. A question keeps three choices at most, which is what the narrowest host in the table takes. A key in a choice is masked before two labels are compared, so the list that is printed and the list a pick is read against are the same. A description is cut at a fixed length. A label or a header that is too long is not cut, because the cut end could be the part that tells two choices apart: the choice is dropped, and the header falls back to the question's number. A choice that holds a link is dropped; a bare domain name is not counted as a link, as in the brief. When the first choice is the one dropped, the question is asked open, because the next choice would otherwise be shown as the suggestion. A malformed list of choices makes its question open and never fails the step.

**Screened.** Since slice 1 the safety screen reads the answers before any other step does, as one more task in a run that has answers. The stricter of the two screen results counts, a damaged screen counts as caution at least, and a block ends the run. Answers are written into a model's task as JSON after a fixed sentence, so an answer of several lines cannot pass for part of the task.

## What does not change

| Rule | How the design keeps it |
|---|---|
| The safety screen | Only the person's own `--no-enhance` skips it. No card, choice or tier turns it off |
| The person's choice of tier and ending | No card asks for either, and no card carries a suggestion for either |
| The person's choice of another round and its direction | The card's choices are fixed words from the build plus the report's own direction numbers. None is marked as suggested, and no command is printed with a direction filled in |
| No hosted service | Cards are drawn by the host the person already runs |
| No key in the skill's script | The script still makes no network call and reads no key or config file |
| Nothing is faked | A suggestion never becomes an answer on its own. An answer the host gave without the person is a skip |
| A run folder is untrusted input | Questions, choices and answers are read back through `RunStore`, rebuilt field by field and printed as one line |
| The output agents rely on | New JSON fields are added together with `SKILL.md`, both help texts and both READMEs |

## Slices

| Slice | What it builds | Waits on |
|---|---|---|
| 1 | One round of up to eight questions, one decision each, typed as before. The screen reads the answers, answers are written into tasks as JSON, and questions are stored as one line | Built |
| 2 | Choices and cards for those questions, in the skill and the CLI | Built |
| 3 | Up to four follow-ups, the playback card, and cards for start building, retry and another round | Slice 2 |
| 4 | A question round after the reviewers and before the prompt | A decision on what the review stage is for |
| 5 | Looking up facts in the project's files | A decision by the maintainer. It needs its own flag and its own screen |

## Not checked

- Only Claude Code's card was run, twice, by the agent that built slice 2 and not by a person who wanted an answer. Codex, Gemini CLI, OpenCode and Copilot were read and not run. Cursor, Amp, Windsurf and goose could not be confirmed from their documentation.
- Whether choices change what people answer was not counted. Both checks in `eval/` ran before a question had choices, and a suggestion that is listed first may be picked because it is first.
- The first pass now also writes the choices, and its token limit was raised from 4,000 to 5,200 for that. The number is an estimate.
- The check in `eval/question-step/` counts facts. It does not show that the finished prompt leads a coding agent to do more of what the person needed.
- More questions may draw more "no strong view" answers, and the step that writes the prompt may turn those into work that is held back.
