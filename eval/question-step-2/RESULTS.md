# Do one plain writer's questions bring out more than the question step's? Results, 2027-01-02

**No gain is shown, so the one-writer step is not merged.** The one-writer step brought out 4.85 of 6 deciding facts per idea and the current question step 4.69. The mean gain is +0.15 fact, where mark 1 of the [protocol](PROTOCOL.md) asks for at least +0.4, and p is 0.31, where it asks for 0.10 or less. The one-writer step gained one fact on three ideas, lost one on one idea and drew on nine. With p of 0.05 in place of 0.10 the mark would not have been met either.

**Mark 2 is met: the writer inside the product asks about as well as the plain writer it was taken from.** The plain writer brought out 5.23. The one-writer step is 0.38 fact behind it, where the protocol allows 0.5. Mark 2 does not decide the merge.

| Idea | Current step | One-writer step | Plain writer | One-writer minus current | One-writer minus plain |
|---|---|---|---|---|---|
| q1 Pool closure handling | 5 | 5 | 5 | 0 | 0 |
| q2 Container deposit scheme | 4 | 5 | 5 | +1 | 0 |
| q3 Make-up lesson booking | 6 | 6 | 6 | 0 | 0 |
| q4 Box office ticket swaps | 5 | 5 | 5 | 0 | 0 |
| q5 Costume production bookings | 3 | 4 | 6 | +1 | -2 |
| q6 Prepaid session blocks | 4 | 4 | 4 | 0 | 0 |
| q7 Late cancellation fee | 5 | 6 | 6 | +1 | 0 |
| q8 Veg box holds | 5 | 5 | 6 | 0 | -1 |
| q9 Kiln space booking | 5 | 4 | 5 | -1 | -1 |
| q10 Repair target dates | 4 | 4 | 5 | 0 | -1 |
| q11 Laundry weight billing | 5 | 5 | 5 | 0 | 0 |
| q12 Print shop deposits | 5 | 5 | 4 | 0 | +1 |
| q13 Campsite booking deposits | 5 | 5 | 6 | 0 | -1 |
| **Mean** | **4.69** | **4.85** | **5.23** | **+0.15** | **-0.38** |

| Writer | Questions per idea | Decisions asked for per idea | Facts per decision asked for | Facts per 100 question words | Answers "no strong view" | Facts by the position of the question that drew them out |
|---|---|---|---|---|---|---|
| Current step | 7.7 | 7.8 | 0.60 | 2.5 | 24% | 11, 8, 9, 7, 11, 9, 4, 2 |
| One-writer step | 7.7 | 9.0 | 0.54 | 2.2 | 21% | 9, 10, 9, 10, 9, 9, 5, 2 |
| Plain writer | 7.9 | 9.5 | 0.55 | 1.8 | 20% | 10, 11, 11, 10, 9, 10, 5, 2 |

Run `node count.mjs results.json questions.json` to get these numbers again. `material.json` holds the thirteen ideas with their facts, `questions.json` every question and answer, and `results.json` every judging.

## What the numbers say

- **The count follows how much a writer asks for.** The current step asked for 7.8 decisions per idea, the one-writer step for 9.0 and the plain writer for 9.5, and the facts found rise in that order. For each decision asked for, the current step found the most: 0.60 facts, against 0.54 and 0.55.
- **The current step keeps to one decision a question, and the other two do not.** The judges counted two or more decisions in 1 of the current step's 100 questions, in 15 of the one-writer step's 100 and in 20 of the plain writer's 103. All three are told to ask for one decision each.
- **The same wording asks for less inside the product than alone.** The one-writer step's questions are shorter than the plain writer's (29 words against 36) and hold fewer decisions. What differs between the two is listed in the protocol: the first sentence, the answer as one JSON object, and the text arriving as a task's input. Which of these matters is not measured.
- **The plain writer is still ahead of the current step.** By 0.54 fact here, and by 0.7 in the first check. This check did not set out to test that difference: its p of 0.055 is worked out afterwards and is not a mark.
- **The one-writer step is not the current step with more added.** Of the 78 deciding facts both found 58 and neither found 12. The one-writer step alone found 5 and the current step alone found 3.
- **All three draw "no strong view" about as often:** to between 20% and 24% of their questions.

## Where the one-writer step lost to the plain writer

This sorting was done after counting, by the person running the check, who knew which list was whose.

Of the 78 deciding facts, both writers found 62 and neither found 9. The plain writer alone found 6 and the one-writer step alone found 1.

- **Four of the 6 came out of a question about something next to the fact.** The plain writer asked whether costumes on one booking share a hire period and when a production pays (q5), from which moment a repair's time is counted (q10), and how a deposit is taken (q13). In each case the fact sheet answered with the whole fact: the hold from the fitting day, the single deposit for a production, the target date after a change of priority, and the deposits that stay out of the till total. A real person may not volunteer that much.
- **Two the plain writer asked about directly and the one-writer step did not:** whether a held box stays on the packing list (q8), and how a piece's measurements are rounded (q9).

## How the check went

- **132 agent calls, as planned:** 13 authors, 73 tasks of the two board steps, 13 plain writers, 13 answerers, 16 judges, and 4 for the two runs that were continued. No author's material had to be written again, the script rejected no task's answer, no agent died, and every run printed its questions.
- **Every safety screen an agent answered passed the text as clean:** the current step's thirteen and the one-writer step's two. So no one-writer run had to be run again in full.
- **The scripts.** The one-writer step is `skills/aidea/scripts/aidea.mjs` as built in commit eac8888 of this change's branch (SHA-256 `c1602187d66d…`), the commit that added the protocol. The current step is the same file at commit b198699 (`99c444357ab1…`). The one-writer step is not on the main branch, because mark 1 was not met: its code is in commits eac8888 and e44ed3a of pull request 66, and so is the test that the protocol names.
- **What the one-writer step's writer was told,** since that script is not kept here: "A person wants something built or changed by a coding agent. You are going to write the prompt that the coding agent works from. Before you write it you may ask the person up to 8 questions, each asking for one decision. You will get the answers, and then you write the prompt. For now, write only your questions. Do not write the prompt yet. JSON only, no markdown: {"questions":["a question, max 8"]} An empty list if you have none." Its input was "What the person wrote:" followed by the text.
- **Each agent made only the calls its job needs:** one read and one write for a board task, an answerer and a judge, and one write for an author and a plain writer. That is counted from the session's tool calls. Which files they touched was not checked against a log.
- **The two judges agreed on all 54 verdicts given twice,** and on 71 of 72 counts of decisions. Both are the same model reading the same file, so this shows that the judging is repeatable, not that it is right.
- **The rest of a run works with a real model.** For q1 and q2 the one-writer run went on after the counting: the person's answers went to the script, and the safety screen of the answers and the second refinement each went to a fresh agent. The script accepted all four answers at the first try, both screens passed the answers as clean, and both runs handed out their six reviewers' tasks. The answers' safety screen has the same instructions on the main branch. The second refinement's instructions there still hold the paragraph about follow-up questions, which the one-writer step had removed.

## What was done differently from the protocol

- **Two files of this folder changed after the first commit.** A review found that a comment in `power.mjs` described one simulated case wrongly, and that the self-check of `count.mjs` for a judging with too few answers passed for another reason. The comment and the self-check were corrected. The marks, the counting and the numbers `power.mjs` prints are unchanged.
- **Two of the new requests have a theme that the first check also had.** The language school's author wrote about catching up missed lessons (q3) and the physiotherapy clinic's about prepaid blocks of sessions (q6). The first check had make-up classes for children and prepaid lesson blocks. The fields, the authors and the requests are new, and authors were told to read nothing outside their folder. All three writers found the same number of facts on both ideas, so neither moves a mark.

Nothing else was done differently.

## Does the new material behave like the old?

Nearly. The current step found 4.69 facts per idea here and 4.2 in the first check, and the plain writer 5.23 here and 4.9 there. Both found more, so these ideas give their facts up a little more easily. The distance between the two is about the same: 0.54 fact here and 0.7 there.

## What this does not show

The limits the protocol fixed in advance all hold. Three of them matter for reading these results:

- **It counts facts, not builds.** Nothing here shows that either step's prompt leads a coding agent to do more of what the person needed.
- **A fact sheet favours packed and broad questions.** It returns a whole fact for a question that touches part of it. Four of the six facts that only the plain writer found came out that way. The current step's one-decision questions may do better with a real person than they did here. That is not measured.
- **One model plays every part.** Authors and question writers share one idea of what needs asking, which raises every writer's count and shrinks the differences between them.

## What follows

- By the protocol the one-writer step is not merged. The question step stays as it was built at b198699.
- Two checks now put a plain writer about half a fact ahead of the board's question step. Both times that lead goes with the extra decisions the plain writer packs into its questions, and the answers came from a fact sheet, which rewards that. Giving the board's questions to one writer with the plain wording did not close the gap.
- What happens to the one-writer change is the maintainer's to decide.
