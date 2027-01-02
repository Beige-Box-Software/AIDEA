# Do one plain writer's questions bring out more than the question step's? Protocol

Written and committed before any idea, question, answer or count for this check existed. Nothing here changes afterwards. Anything that had to be done differently is listed as a deviation in `RESULTS.md`.

The [first check](../question-step/RESULTS.md) counted how many of six deciding facts each of four question writers brought out: the question step of that time 4.2, and one plain writer allowed the same eight questions 4.9. The plain writer was ahead by 0.7 fact, which that check had not set out to test (p 0.047, worked out afterwards). The commit that adds this file therefore gives the board's questions to one writer with the plain writer's wording, in place of the Intent Analyst and the orchestrator that merged them. This check counts whether that brings out more deciding facts on ideas nobody has measured. Nothing is built.

## Question

For the same request, does the one-writer step bring out more deciding facts than the current question step? And does the writer inside the product ask as well as the plain writer it was taken from?

A deciding fact is how the organisation wants the change to behave in a situation that will certainly come up, where a sensible builder's own guess would probably differ. Each idea has six.

## What is frozen

- **The one-writer step** is the refine step as built in the commit that adds this file (`skills/aidea/scripts/aidea.mjs`). If the question writer's instructions, or what it is given to read, change after that commit, this check is void and is run again on new ideas. Any other later change to the script is named in `RESULTS.md`, with a comparison of the writer's task file for one fixed text before and after.
- **The current step** is the same script as built at commit b198699, the last one before the change.
- The writer's instructions are the plain writer's wording of the first check with three changes, all made before this check: the first sentence no longer says that the software is already in use, the answer is one JSON object, and the person's text arrives as the task's input. They name no kind of decision and give no example question. The new authors work to the brief of the first check, which lists no sides a deciding fact may be about.

## Ideas

Thirteen new change requests to software an organisation already uses, one for each of these fields: a community swimming pool, a microbrewery that supplies pubs, a language school for adults, a community theatre's box office, a costume hire shop, a physiotherapy clinic, a car-sharing co-operative, a farm shop's vegetable box scheme, a pottery studio that hires out kiln space, a housing co-operative's repairs desk, a laundry that serves hotels, a small print shop, a campsite. None of the ideas of the three earlier measurements or of `eval/ideas/` is used.

Thirteen separate agents write them to [`AUTHOR-BRIEF.md`](../question-step/AUTHOR-BRIEF.md) of the first check, unchanged: a request and 12 facts the person knows but does not mention, six of them deciding. There is no application and there are no checks, because nothing is built. The person running the check chose the fields, reads everything and changes nothing. Material that does not have the shape the brief asks for is written again by a new author, and that is reported.

Thirteen and not ten, for the same number of agent calls: in the one-writer step the questions come from one call, so for most ideas only that call needs an agent (see below). The calls this frees pay for three more ideas, which is what makes the pass mark below worth setting.

## The three question writers

All three get the same text: the request, followed by "(This is a change to software we already use. The coding agent will have the code in front of it; you do not.)" None sees the facts. The wording each agent gets is in `WRITERS.md`.

- **cur.** The current step, standard tier, default options, run from the script built at b198699 up to `status: "questions"`. Each of its four tasks goes to its own fresh agent. Up to 8 questions.
- **one.** The one-writer step, run the same way from the script built at the commit that adds this file. Its first step hands out the three specialists' tasks, and its second the first refinement and the question writer. Up to 8 questions.
  - For q1 and q2 each of the five tasks goes to its own fresh agent, which also shows that the whole first pass runs with a real model.
  - For q3 to q13 only the question writer's task goes to a fresh agent. The other four answer files get the fixed answers in `WRITERS.md`: a safety screen that passes the text as clean, a refinement that does not block, and nothing else of substance. The script takes the wording of the questions from the writer alone, whatever the other four answer (a test in `test/question-writer.test.ts` holds it to that). Those four can change the questions in two ways only, and the fixed answers do neither: after a safety screen that did not pass the text as clean, the writer gets one more rule in its instructions and is told what the screen flagged; and a screen or a refinement that blocks the idea ends the run with no questions. In the first check no screen stopped a run. Its report did not record the levels; the run folders, which are not kept in this repository, showed all twenty as clean. Here the current step's screen is answered by an agent for every idea. A screen passes an idea as clean when the script reads it so: level "clean", no injection risk and no hard flag listed, and an answer accepted as written (not repaired, cut off, declined or failed). If the current step's screen does not pass an idea as clean, the one-writer step is run again for that idea with all five tasks answered by agents, that run counts, and it is reported.
- **plain8.** One fresh agent that will write the prompt alone and may first ask up to 8 questions, each for one decision: the wording of the first check, unchanged.

Only the questions are collected. No writer goes on to write a prompt. A task whose answer the script rejects goes to another fresh agent, as the script asks, and that is reported.

A run of either step that leaves the refine step without printing questions counts as a list with no questions, so none of its six facts is found. That covers a writer with nothing to ask, a writer or a refinement whose answer the script rejects on every try, and a screen or a refinement that blocks the idea. Such a run is not started again, and it is reported. The same holds for a plain writer that returns an empty list.

## Answers

For each idea one separate agent plays the person. It gets the request, the 12 facts and the three writers' questions as three lists named A to C, in the order `orders.json` fixes for that idea. The orders were drawn once by a shuffle before any idea existed. The file is the draw: the shuffle itself is not kept, so it cannot be run again. It answers every question by the rule of the first check ([`ANSWERER.md`](../question-step/ANSWERER.md), unchanged): what the facts or the request say about it, and otherwise "I have no strong view on that, use your judgement." It never offers a fact the question does not touch.

## Counting

One judge per idea gets the request, the six deciding facts and the three lists with their answers, named A to C in the same order ([`JUDGE.md`](../question-step/JUDGE.md), unchanged). The brief does not say what the lists are or that they come from different writers.

- A fact is found in a list when the answers in that list, read together with the request, state what the fact decides. Part of a fact is not enough, and it does not matter which question drew it out.
- For each found fact the judge names the first question whose answer states it.
- For each question the judge counts how many separate decisions it asks the person for.

For ideas q3, q7 and q11 a second judge does the same, only to measure agreement. The first judging counts.

An agent that dies for a reason outside the work is replaced once, and that is reported.

## Pass marks

For each idea, difference = deciding facts found by the one-writer step minus deciding facts found by the current step, of 6.

- **Mark 1. The one-writer step brings out more** if the mean difference over the thirteen ideas is at least +0.4 fact and the exact one-sided sign-flip test on the thirteen differences gives p of 0.10 or less. Then the change is merged. Otherwise **no gain is shown**, the change is not merged as it stands, and the maintainer decides what happens to it.
- **Mark 2. The writer inside the product asks about as well as the plain writer** if the mean of one minus plain8 is no lower than -0.5 fact. Otherwise the report opens by saying that the product's writer brings out less than the plain wording it was taken from. Mark 2 does not decide the merge.

Why mark 1 is lower than the first check's (+0.7 fact and p of 0.05 or less): this check repeats a comparison that the first check already made once, and the step it decides on can be changed back by reverting one commit. With thirteen ideas, the first check's mark would miss a real gap of the size seen there more than one time in two. That is an argument for the lower mean only. The looser p is a choice: with p of 0.05 the same simulation meets the mark 74% of the time for a real gap of that size and 3% of the time with none, and p of 0.10 trades that for 85% and 6%. A wrong pass here costs one model call in every run until the commit is reverted, and a wrong miss throws away a gain that two counts would have pointed to. A gap under +0.4 fact is not worth a model call in every run. Whatever the outcome, the mean and p are reported as they are, and so is whether the mark would have been met at p of 0.05.

`count.mjs` works both marks out from `results.json`.

## What size of difference this can find

`power.mjs` simulates mark 1 with the spread the first check showed between the plain writer and the current step (its ten per-idea differences, drawn again thirteen at a time): if the true gap is the one seen there (+0.7 fact), the mark is met 85% of the time; at half that gap 34%; with no gap 6%.

## Also run, but not part of the marks

For q1 and q2 the one-writer run is continued after the counting: the person's answers to its questions go to the script (`answer --file`), the safety screen of the answers and the second refinement each go to a fresh agent, and the run is moved on until it hands out the reviewers' tasks. No real model had answered those two steps before. This shows only whether the script accepts a real model's answers there.

## Also reported, but not part of the marks

Facts found by each writer for each idea; the current step and plain8 against the first check's 4.2 and 4.9 of 6 (if they land far from those, the new material does not behave like the old, and the report says so); decisions asked for by each writer; facts for each decision asked for; facts per 100 question words; facts by the position of the question that drew them out; the share of answers that were "no strong view"; how far the two judges agree; how many safety screens passed the text as clean; agent calls (132 are planned).

## Known limits, fixed in advance

- It counts facts. It does not show that the finished prompt leads a coding agent to do more of what the person needed: that takes builds.
- The change also takes the questions out of the Intent Analyst's and the orchestrator's instructions. What that does to the refined request is not measured: no fact is counted from it.
- What the writer asks after a safety screen that did not pass the text as clean is not measured. These requests are harmless.
- More questions may draw more "no strong view" answers, and the step that writes the prompt may turn those into work that is held back. That is not measured here.
- One model, the session's own, plays every part: author, every question writer, person and judge. No API key is used. Authors and question writers share one idea of what needs asking, which raises every writer's count.
- The answers come from a fact sheet, not from a real person: a whole fact comes back for a question that touches part of it, nothing is skipped, and no preference is invented.
- The material has no application behind it.
- Thirteen requests from small organisations.
- Every agent starts with this repository's rules for coding agents in front of it, which say what the product is. So nobody can promise that a judge does not know a board exists, only that its brief does not say which list is whose.
- That agents stayed inside their own folders is an instruction. It is not checked against a log.
