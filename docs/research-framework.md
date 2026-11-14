# NeuroFocus research framework

This document is the scientific specification for every cognitive exercise in
NeuroFocus. It records **what each task is based on, what it measures, how its
difficulty is defined, and what it cannot tell a user**. The in-app "Nauka"
(Research & Science) section is a plain-language rendering of this file.

Every reference below was checked against its Crossref DOI record (title,
first author, year, journal) on 2026-11-01. Nothing here is paraphrased from
memory without a resolvable source.

---

## 1. Position statement

1. **Paradigm ≠ training benefit.** Each exercise borrows an experimental task
   that researchers use to *measure* a cognitive process under controlled
   conditions. That a task measures something well says nothing about whether
   *practising* it improves daily life.
2. **Transfer is weak.** Large reviews find that practice improves performance
   on the practised task and closely similar tasks (near transfer). They find
   little or no reliable improvement on untrained abilities such as
   intelligence, school achievement or everyday attention (far transfer)
   [Simons 2016; Melby-Lervåg 2016]. NeuroFocus never claims otherwise.
3. **Not a clinical instrument.** No exercise is a validated
   neuropsychological test. Scores are not normed, are not compared with
   population data, and must not be read as diagnosis. We never compute a global
   "brain score", IQ, brain age or health percentage.
4. **Self-comparison only, within the same configuration.** A result is only
   compared with earlier results from the *same exercise, variant, difficulty
   level and options* (the `configKey`). Different configurations are different
   tasks.
5. **Why include it at all?** Short, well-defined tasks give a structured break
   that is not scrolling. They make abstract ideas tangible (interference,
   inhibition, working-memory load). They also give users honest feedback about
   their own performance and how it varies with sleep, time of day and
   distraction. Smartphone-related attention concerns [Ophir 2009; Wilmer 2017]
   motivate the Digital Balance and Focus features more than the exercises.

### Evidence classes used in the app

| Class | Label in app | Meaning |
| --- | --- | --- |
| A | *Utemeljena paradigma* (established paradigm) | Follows a published experimental procedure closely; parameters are within ranges used in the literature. |
| B | *Inspirisano paradigmom* (inspired by a paradigm) | Same construct and logic as a published task, but the stimuli and parameters are our own design. |
| C | *Istraživačka zagonetka* (exploratory puzzle) | No direct validated paradigm; designed for engagement and reasoning practice. |

No exercise has class "evidence of real-world benefit".

### Executive-function framing

We organise the library with the executive-function model reviewed by Diamond
(2013) and the unity/diversity model of Miyake et al. (2000). That gives three
core functions: **inhibitory control** (including interference control),
**working memory**, and **cognitive flexibility / shifting**. Attention and
processing speed are added as supporting categories.

| App category | Constructs | Exercises |
| --- | --- | --- |
| A. Pažnja i koncentracija (attention) | selective attention, interference control, sustained attention | Stroop, Visual Search, Sustained Attention |
| B. Memorija i radna memorija (memory) | spatial short-term memory, working-memory updating, serial order memory | Memory Grid, N-Back, Sequence Recall |
| C. Kognitivna kontrola (control) | response inhibition, task-set switching, flanker interference | Go/No-Go, Task Switching, Flanker |
| D. Brzina obrade i fleksibilnost (speed and flexibility) | perceptual comparison speed, set shifting, rule induction | Symbol Matching, Rule Shift, Pattern Recognition |

---

## 2. Measurement principles (all exercises)

- **Seeded, reproducible trial generation.** Each session stores a numeric seed;
  the same seed and configuration always produce the same trial sequence.
- **Reaction time (RT)** is measured with `performance.now()` from the first
  animation frame after the stimulus is committed to the DOM to the input
  event. We report the **median RT of correct responses** because the median
  is robust to the long right tail of RT distributions [Ratcliff 1993].
  Responses faster than **150 ms** count as anticipations and are excluded from
  RT statistics.
- **Browser timing limits.** Consumer browsers and devices add display and
  input latency of typically tens of milliseconds, with variance that differs
  by browser, OS and hardware [Anwyl-Irvine 2020; Bridges 2020]. Differences
  *within one person on one device* (for example an interference effect) are
  more trustworthy than absolute RTs. Comparisons across devices are not
  meaningful. The app states this on result screens and in the Science section.
- **Interruptions.** If the tab is hidden or the user pauses, the trial in
  progress is discarded and repeated after resuming. The number of
  interruptions is stored with the result.
- **Practice rounds** use the same rules with trial-by-trial feedback and are
  never saved.
- **Trial-level records** (condition, stimulus, expected response, response,
  correctness, RT, outcome, adaptive level) are stored with every result so a
  future backend can re-score sessions.

### Result semantics (schema v3)

- `accuracy` = correct ÷ scored trials, for every exercise. Unscored trials:
  the first n items of each n-back block. Item-level accuracy for recall tasks
  is `metrics.itemAccuracy`.
- Outcomes per response mode:
  - choice: `correct`, `incorrect`, `timeout`
  - detection (SART, Go/No-Go, N-back): `hit`, `miss`, `false-alarm`,
    `correct-rejection`. A key other than the target key is `incorrect` and is
    left out of signal-detection counts.
  - recall: `correct`, `incorrect`
- `taskVersion` (`TASK_VERSIONS` in `src/domain/exercises.ts`) is bumped for
  any change that could alter trials or scores for the same seed and
  configuration. Golden snapshots (`tests/scoring-golden.test.ts`) fail on
  such changes until they are made deliberately.

### Difficulty model

Each exercise exposes up to four levels — Beginner, Intermediate, Advanced and
Adaptive. Each level changes a **named task parameter** (set size, load, spacing,
preparation time, go probability…), never just "faster". Adaptive levels use
**transparent block-wise rules**: after each block, compare accuracy (or error
count) with fixed thresholds and move the parameter one step up or down. The
rule is shown to the user. Two exercises have no adaptive level on purpose
(Sustained Attention, Rule Shift); see their sections for why.

### Colour and accessibility

- Stimulus colours come from the Okabe–Ito colour-universal-design palette
  (Okabe & Ito, *Color Universal Design*, 2008, a non-peer-reviewed web guide),
  chosen to stay distinguishable for the common colour-vision deficiencies.
  Stimulus pairs that must be told apart also differ in luminance.
- A preference, **"Uzorci umjesto boja"** (patterns instead of colours),
  replaces colour as a stimulus dimension with fill patterns (solid, outline,
  stripes, dots, …). It applies wherever colour is incidental to the task:
  Visual Search, Symbol Matching, Rule Shift, Pattern Recognition, Sequence
  Recall.
- Stroop is inherently a colour task and has no pattern substitute. Its
  overview warns users with colour-vision differences, and its results add a
  note.
- Category identity in the UI uses a shape glyph as well as a colour.

---

## 3. Exercises

Notation: *RT* = reaction time; *ITI* = inter-trial interval; *SOA* = stimulus
onset asynchrony.

### A1. Stroop izazov — advanced (class A)

- **Basis.** Stroop (1935): naming the ink colour of a colour word is slowed
  when the word names a different colour. MacLeod (1991) reviews the effect and
  defines *interference* (incongruent vs neutral) and *facilitation* (neutral
  vs congruent) against a neutral baseline.
- **Constructs.** Interference control / selective attention (Diamond 2013).
- **Stimuli.** A colour word (CRVENA, PLAVA, ZELENA, ŽUTA, NARANDŽASTA,
  LJUBIČASTA) or a neutral string of X's of matched length, printed in one of
  the active ink colours. The response is the *ink colour*, given with labelled
  swatch buttons or number keys 1–6.
- **Conditions.** Congruent (word = ink), incongruent (word ≠ ink), neutral
  (XXXX). Equal thirds, ink colours balanced across conditions, shuffled. No
  identical trial twice in a row.
- **Difficulty.**

| Level | Ink colours | Trials | Other |
| --- | --- | --- | --- |
| Beginner | 3 | 24 | — |
| Intermediate | 4 | 36 | — |
| Advanced | 6 | 48 | — |
| Adaptive | 3 → 4 → 6 | 4 × 12 | after each block: accuracy ≥ 92 % → more colours; < 75 % → fewer |

  Optional **timed challenge** (any level): 2000 ms response deadline;
  timeouts count as errors. More response alternatives increase
  response-selection load. The congruency proportion stays fixed because it
  changes the size of the effect itself (MacLeod 1991).
- **Outcomes.** Accuracy; median correct RT per condition; **interference** =
  RT(incongruent) − RT(neutral); facilitation = RT(neutral) − RT(congruent);
  incongruent errors; timeouts. Primary metric: interference (lower is better).
- **Limitations.** Button-press Stroop differs from the original vocal naming
  task. The effect depends on reading fluency in the stimulus language. The
  task cannot be done fairly with some colour-vision deficiencies.
- **References.** Stroop 1935; MacLeod 1991; Diamond 2013.

### A2. Vizuelna pretraga — Visual Search (class A)

- **Basis.** Feature-integration theory (Treisman & Gelade 1980): a target
  defined by a single feature "pops out", and its RT barely depends on set
  size. A target defined by a conjunction of features needs serial or guided
  search, so RT rises with set size. Guided Search (Wolfe 1994) refines this
  account.
- **Constructs.** Selective visual attention, search efficiency.
- **Stimuli.** Orange circle target. *Feature* trials: distractors are blue
  circles. *Conjunction* trials: distractors are orange squares and blue
  circles. Items sit on a jittered grid. The target is present on 50 % of
  trials. With "patterns instead of colours", orange/blue becomes
  filled/outline.
- **Responses.** "Ima" (present: J / →) or "Nema" (absent: F / ←). Timeout
  6000 ms.
- **Difficulty.**

| Level | Conditions | Set sizes | Trials |
| --- | --- | --- | --- |
| Beginner | feature | 4, 8 | 24 |
| Intermediate | feature + conjunction | 4, 8, 16 | 48 |
| Advanced | conjunction | 8, 16, 24 | 48 |
| Adaptive | conjunction | 4 → 24 in steps of 4 | 6 × 8; accuracy ≥ 90 % → larger set, < 75 % → smaller |

- **Outcomes.** Accuracy, median RT (present / absent), miss rate, and **search
  slope** (ms per item) from a least-squares fit of correct target-present RT
  on set size, per condition. Primary metric: conjunction slope (feature slope
  or present RT where no conjunction trials exist).
- **Limitations.** Few trials per set size make slopes noisy. Screen size
  changes item density.
- **References.** Treisman & Gelade 1980; Wolfe 1994.

### A3. Održana pažnja — Sustained Attention (class A)

- **Basis.** Sustained Attention to Response Task (SART; Robertson et al.
  1997): digits 1–9 appear one at a time. Respond to every digit except one
  rare no-go digit (3). Errors of commission index lapses of sustained
  attention. Vigilance research dates back to Mackworth (1948); the continuous
  performance test is Rosvold et al. (1956).
- **Constructs.** Sustained attention, vigilance, response control under
  monotony.
- **Stimuli.** Digits in cycles of 1–9 (each cycle shuffled, so the no-go rate
  is 1/9 ≈ 11 %). Each digit is drawn at one of five sizes, as in the original,
  and followed by a mask (⊗). Fixed SOA: the next digit arrives on schedule
  whether or not the user responded.
- **Difficulty** (duration and stimulus exposure, as in the original
  procedure):

| Level | Trials | Digit | Mask |
| --- | --- | --- | --- |
| Beginner | 54 | 400 ms | 900 ms |
| Intermediate | 108 | 300 ms | 900 ms |
| Advanced | 225 | 250 ms | 900 ms (original parameters) |

  **No adaptive level.** Sustained attention is defined by monotony over time;
  changing the task mid-session would remove the very property being measured.
- **Outcomes.** Commission errors (pressing on 3) and their rate, omissions,
  median go RT, RT variability (coefficient of variation), median go RT per
  quarter of the session, and **vigilance change** = median RT in the last
  quarter − first quarter. Primary metric: commission rate.
- **Limitations.** Short sessions (beginner) show little decrement. SART
  errors also reflect speed–accuracy strategy, not only attention.
- **References.** Robertson 1997; Mackworth 1948; Rosvold 1956.

### B1. Memorijska mreža — Memory Grid, advanced (class A for sequential, B for pattern)

- **Basis.** The Corsi block-tapping task: locations are shown one at a time
  and the user taps them back in order. Kessels et al. (2000) give a
  standardised procedure (two trials per length; stop when both fail; block
  span and total score). Berch, Krikorian & Huha (1998) discuss forward vs
  backward administration and its methodological issues.
- **Variants** (clearly separated):
  - *Redom* (forward): repeat the sequence in the same order — Corsi forward.
  - *Unazad* (reverse): repeat it in reverse order — backward Corsi. This adds
    a manipulation demand; the evidence that backward is "harder" is mixed
    (Berch 1998).
  - *Uzorak* (pattern): all cells light at once; recall in any order. Spatial
    pattern memory, class B.
- **Difficulty.**

| Level | Grid | Start length | Item on / gap |
| --- | --- | --- | --- |
| Beginner | 3 × 3 | 2 | 1000 / 250 ms |
| Intermediate | 4 × 4 | 3 | 800 / 200 ms |
| Advanced | 5 × 5 | 4 | 600 / 200 ms |
| Adaptive | 4 × 4 | 3 | 1-up/1-down staircase, 14 trials |

  **Presentation speed** (slower / standard / faster: ×1.25 / ×1 / ×0.75) is
  a separate option and part of the `configKey`.
- **Outcomes.** Span (longest correctly recalled length), Kessels total score
  (span × number of correct trials), correct trials, item accuracy, accuracy by
  serial position (sequential variants). For adaptive: threshold = mean length
  of the last 8 trials. Primary metric: span (threshold for adaptive).
- **Limitations.** Touch input on small screens adds motor demand. Not normed.
- **References.** Kessels 2000; Berch 1998.

### B2. N-back (class A)

- **Basis.** Kirchner (1958) introduced the task: decide whether the current
  item matches the one *n* steps back. It is the most common working-memory
  task in neuroimaging (Owen et al. 2005 meta-analysis). Kane et al. (2007)
  show that n-back correlates only weakly with complex span tasks, so it should
  not be treated as *the* measure of working memory. Our adaptive rule follows
  the block logic of Jaeggi et al. (2008). We cite that paper **only** for the
  procedure; its claim of improved fluid intelligence has not held up in later
  meta-analyses [Melby-Lervåg 2016; Simons 2016].
- **Variants.** *Pozicija* (position in a 3 × 3 grid) or *Simbol* (one of
  eight shapes).
- **Stimuli and timing.** Each block has 20 + n trials with exactly 6 targets
  (30 %). Non-targets never match the item n back. Stimulus 500 ms; SOA 2500 ms
  (3000 ms at beginner). The user presses "Podudaranje" (match: space / J) only
  on targets.
- **Difficulty.** Beginner 1-back (2 blocks); Intermediate 2-back (2 blocks);
  Advanced 3-back (2 blocks); Adaptive starts at 1-back for 4 blocks: ≤ 2 errors
  in a block → n + 1; ≥ 6 errors → n − 1 (minimum 1).
- **Outcomes.** Hits, misses, false alarms, correct rejections, hit rate,
  false-alarm rate, accuracy, median hit RT, highest and mean n (adaptive).
  Primary metric: accuracy (mean n for adaptive).
- **Limitations.** Familiarity-based strategies can inflate performance. There
  are no lure trials, so the familiarity/recollection distinction is not
  measured. **No transfer to intelligence should be assumed.**
- **References.** Kirchner 1958; Owen 2005; Kane 2007; Jaeggi 2008 (procedure
  only); Melby-Lervåg 2016; Simons 2016.

### B3. Pamćenje niza — Sequence Recall (class B)

- **Basis.** Serial-order short-term memory span, by analogy with the
  forward-span procedure of the Corsi task (Kessels 2000), applied to
  non-verbal symbols.
- **Stimuli.** Symbols, each a unique combination of shape and colour (or
  pattern), shown one at a time in the centre. The user reproduces the order on
  a symbol keypad and can undo the last tap.
- **Difficulty.**

| Level | Symbol set | Start length | Item on / gap |
| --- | --- | --- | --- |
| Beginner | 4 | 3 | 900 / 250 ms |
| Intermediate | 6 | 4 | 750 / 250 ms |
| Advanced | 9 | 5 | 600 / 200 ms |
| Adaptive | 6 | 4 | 1-up/1-down staircase, 14 trials |

  Symbols repeat within a sequence only when the length exceeds the set size.
- **Outcomes.** Span, total score, item accuracy, **accuracy by serial
  position** (primacy/recency), **order errors** (right symbol, wrong position)
  vs **item errors** (symbol not in the list). Primary metric: span (threshold
  for adaptive).
- **Limitations.** Users may verbalise symbols; that is allowed and is part of
  what is measured. Not a standardised span test.
- **References.** Kessels 2000; Berch 1998 (procedure analogy).

### C1. Go/No-Go — advanced (class A)

- **Basis.** Go/no-go tasks require responding to frequent go stimuli and
  withholding responses to no-go stimuli. Verbruggen & Logan (2008) show that
  inhibition can become partly automatic through stimulus–stop associations.
  Wessel (2018) shows that the go/no-go ratio and timing determine how much
  *prepotent* motor activity must be inhibited. Designs with rare no-go
  stimuli and short windows place much higher demands on inhibition.
- **Variants.** *Oblici* (shapes: circle = go, square = no-go) or *Slova*
  (letters: P = go, R = no-go — visually similar, so discrimination demand is
  higher).
- **Timing (all levels).** Stimulus 600 ms, response window 800 ms, jittered
  ITI 700–1200 ms. Only the go probability and length change.
- **Difficulty.**

| Level | Go probability | Trials |
| --- | --- | --- |
| Beginner | 60 % | 40 |
| Intermediate | 75 % | 60 |
| Advanced | 85 % | 80 |
| Adaptive | starts 70 %, ±5 % per 20-trial block (60–90 %) | 80 |

  Adaptive rule: commission rate ≤ 10 % → +5 % go; ≥ 30 % → −5 % go.
- **Outcomes.** Commission errors and rate, omission errors and rate, median go
  RT, go-RT standard deviation, accuracy. Primary metric: commission rate.
- **Limitations.** Associative learning of the no-go stimulus means
  performance improves partly through learning that stimulus, not through
  general inhibition (Verbruggen & Logan 2008).
- **References.** Verbruggen & Logan 2008; Wessel 2018; Diamond 2013.

### C2. Promjena zadatka — Task Switching (class A)

- **Basis.** Switching between two simple tasks produces a *switch cost*:
  slower and less accurate responses on switch trials than on repeat trials.
  Rogers & Monsell (1995) used predictable alternating runs (AABB); Meiran
  (1996) used explicit cues and showed that a longer cue–stimulus interval
  (preparation time) reduces the cost. Monsell (2003) and Kiesel et al. (2010)
  review the field.
- **Stimuli.** A digit 1–9 (not 5) inside a cue frame. *Parnost* (parity —
  diamond frame, label "PARNO / NEPARNO"): odd → left, even → right.
  *Veličina* (magnitude — circle frame, label "MANJE / VEĆE OD 5"): < 5 → left,
  > 5 → right. The cue is shown by frame shape, label and colour.
- **Difficulty** (sequence predictability and preparation time):

| Level | Sequence | Cue–stimulus interval | Trials |
| --- | --- | --- | --- |
| Beginner | alternating runs AABB | 800 ms | 32 |
| Intermediate | random cued, p(switch) = .5 | 400 ms | 48 |
| Advanced | random cued, p(switch) = .5 | 100 ms | 64 |
| Adaptive | random cued | 800 → 100 ms in 5 steps | 4 × 16; accuracy ≥ 90 % → shorter, < 75 % → longer |

- **Outcomes.** Accuracy; median correct RT on repeat and switch trials;
  **switch cost** (RT) = switch − repeat; error switch cost (percentage points);
  response-congruency effect. The first trial of a block and trials right after
  an error are excluded from RT costs. Primary metric: switch cost.
- **Limitations.** Mixing costs (pure vs mixed blocks) are not measured. The
  parity/magnitude mapping is learned within the session.
- **References.** Rogers & Monsell 1995; Meiran 1996; Monsell 2003; Kiesel 2010.

### C3. Flanker (class A)

- **Basis.** Eriksen & Eriksen (1974): identifying a central target is slowed
  by incompatible flanking stimuli, and the effect grows as flankers move
  closer to the target. We use the common arrow version of the task.
- **Stimuli.** A row of arrows. Congruent (→→→→→), incongruent (→→←→→), neutral
  (– – ← – –). Equal thirds. Respond to the centre arrow with ← / → keys or
  buttons.
- **Difficulty** (target–flanker spacing and number of flankers — the
  parameters Eriksen & Eriksen manipulated):

| Level | Items | Spacing | Trials |
| --- | --- | --- | --- |
| Beginner | 5 | wide (1.0 em) | 30 |
| Intermediate | 5 | standard (0.35 em) | 45 |
| Advanced | 7 | tight (0.1 em) | 60 |
| Adaptive | 5 | 1.0 → 0.1 em in 5 steps | 4 × 15; accuracy ≥ 90 % → closer, < 75 % → wider |

- **Outcomes.** Accuracy per condition, median correct RT per condition,
  **flanker interference** = RT(incongruent) − RT(congruent). Primary metric:
  interference.
- **Limitations.** Arrow flankers differ from the letter stimuli of the
  original. Effects are small (tens of ms), so they are sensitive to device
  latency jitter.
- **References.** Eriksen & Eriksen 1974; Diamond 2013.

### D1. Uparivanje simbola — Symbol Matching (class B)

- **Basis.** Perceptual-comparison speed: decide as fast as possible whether
  two stimuli are identical. Salthouse (1996) treats this kind of task as an
  index of processing speed. NeuroFocus's version is **not** a standardised
  clinical symbol test and is never labelled as one.
- **Stimuli.** Two strings of symbols (shape × colour/pattern). Same on 50 % of
  trials. Different trials change one shape, one colour, or (advanced) swap two
  positions. A "shape differences only" option removes colour differences.
- **Format.** Fixed 60-second session. Answer as many pairs as possible with
  "Isto" (same: J / →) or "Različito" (different: F / ←).
- **Difficulty** (comparison load = symbols per string and difference type):

| Level | Symbols per side | Differences |
| --- | --- | --- |
| Beginner | 1 | shape |
| Intermediate | 2 | shape or colour |
| Advanced | 3 | shape, colour or order swap |
| Adaptive | 1 → 4 | every 10 trials: accuracy ≥ 90 % → +1, < 80 % → −1 |

- **Outcomes.** Correct responses per minute, accuracy, median correct RT,
  errors by difference type. Primary metric: correct per minute.
- **Limitations.** Strongly affected by input device (touch vs keyboard).
  Speed–accuracy trade-off is user-controlled.
- **References.** Salthouse 1996.

### D2. Promjena pravila — Rule Shift (class B, WCST-inspired)

- **Basis.** Berg (1948) introduced card sorting with an unannounced rule that
  changes after a run of correct sorts. The participant must infer the rule
  from feedback and abandon it when it changes. Perseverating on the old rule
  indexes difficulty with set shifting (Miyake et al. 2000; Diamond 2013).
  NeuroFocus uses **its own stimuli and scoring**. It is not the commercial
  Wisconsin Card Sorting Test and produces no clinical scores.
- **Stimuli.** Four reference cards (1 triangle, 2 stars, 3 crosses,
  4 circles, each in its own colour). The stimulus card combines a count, a
  shape and a colour (or pattern) that each point to a *different* reference
  card, so every sort is unambiguous. The user gets feedback (Tačno / Netačno)
  on every trial.
- **Difficulty** (number of dimensions, run length before a shift, whether the
  shift is announced):

| Level | Dimensions | Correct run before shift | Shift announced | Max trials |
| --- | --- | --- | --- | --- |
| Beginner | colour, shape | 6 | yes | 36 |
| Intermediate | colour, shape, count | 8 | no | 48 |
| Advanced | colour, shape, count | 5 | no | 60 |

  **No adaptive level.** The task is itself a rule that changes with
  performance; adding a second adaptive layer would make perseveration scores
  impossible to interpret.
- **Outcomes.** Categories completed, **perseverative errors** (after a shift,
  sorting by the previous rule), other errors, trials to first category,
  failures to maintain set (an error after ≥ 5 consecutive correct, before the
  criterion), accuracy. Primary metric: categories completed.
- **Limitations.** Once users learn that rules cycle, the task becomes easier
  (practice effects are well known for card sorting). Not normed.
- **References.** Berg 1948; Miyake 2000; Diamond 2013.

### D3. Prepoznavanje obrazaca — Pattern Recognition (class C, exploratory)

- **Basis.** Matrix problems in which rows follow rules (constant,
  progression, distribution of three values) are analysed by Carpenter, Just &
  Shell (1990) in their account of Raven's Progressive Matrices. **We do not
  implement Raven's matrices or any intelligence test.** Our items are
  procedurally generated puzzles in the same rule family. They are labelled
  *istraživačka zagonetka* (exploratory puzzle) and their results are never
  described as reasoning ability.
- **Stimuli.** A 3 × 3 matrix with the last cell missing. Cells vary in shape,
  count (1–3) and colour/pattern. Each varying attribute follows one rule
  across columns: progression (+1) or distribution of three. Pick the answer
  from the options.
- **Difficulty** (number of simultaneously varying attributes = number of
  rules):

| Level | Rules per item | Options | Items |
| --- | --- | --- | --- |
| Beginner | 1 | 4 | 8 |
| Intermediate | 2 | 6 | 10 |
| Advanced | 3 | 6 | 12 |
| Adaptive | 1 → 3 | 6 | 12; two correct in a row → +1 rule, an error → −1 |

  Per-item limit 60 s; a timeout counts as an error.
- **Outcomes.** Accuracy, items correct, median solution time for correct
  items, accuracy by rule count. Primary metric: accuracy.
- **Limitations.** Distractors differ from the answer in one attribute, so a
  "most common value" strategy can sometimes find the answer without
  reasoning. This is documented to users. No validity evidence.
- **References.** Carpenter 1990 (rule taxonomy background only).

---

## 4. Training programmes

Programmes are **structured practice routines**, not treatments. Every
programme page restates that practice mainly improves the practised tasks.
There are no streaks, badges or reminders, and a programme can be completed at
most once a day (the app suggests a break afterwards).

| Programme | Steps |
| --- | --- |
| Dnevni fokus (daily focus) | Flanker (intermediate) → Visual Search (intermediate) → Sustained Attention (beginner) |
| Memorija i kontrola (memory and control) | N-back (adaptive) → Go/No-Go (intermediate) → Memory Grid forward (intermediate) |
| Priprema za dubok rad (deep-work preparation) | Flanker (beginner) → Task Switching (beginner) → 25-min Duboki fokus session |
| Balansirana rutina (balanced routine) | One exercise per category, rotating by calendar day (deterministic) |

---

## 5. Data model (for future persistence)

Every result has this shape (`src/domain/types.ts`, `ExerciseResult`, schema v2):
`id, sessionId, exerciseId, variant, difficulty {level, params}, configKey,
seed, startedAt, completedAt, durationMs, interruptions, trials[], metrics{},
primaryMetric, accuracy, medianRtMs, source`. Each trial has this shape: `index,
block, condition, stimulus, expected, response, correct, rtMs, outcome,
anticipation, level`. This maps directly to an `exercise_results` table plus
an `exercise_trials` table (see `BACKEND_ROADMAP.md`).

---

## 6. References (all DOIs verified via Crossref)

**Provided core and critical sources**
- Diamond, A. (2013). Executive functions. *Annual Review of Psychology, 64*, 135–168. https://doi.org/10.1146/annurev-psych-113011-143750
- Stroop, J. R. (1935). Studies of interference in serial verbal reactions. *Journal of Experimental Psychology, 18*(6), 643–662. https://doi.org/10.1037/h0054651
- Verbruggen, F., & Logan, G. D. (2008). Automatic and controlled response inhibition: Associative learning in the go/no-go and stop-signal paradigms. *Journal of Experimental Psychology: General, 137*(4), 649–672. https://doi.org/10.1037/a0013170
- Ophir, E., Nass, C., & Wagner, A. D. (2009). Cognitive control in media multitaskers. *PNAS, 106*(37), 15583–15587. https://doi.org/10.1073/pnas.0903620106
- Wilmer, H. H., Sherman, L. E., & Chein, J. M. (2017). Smartphones and cognition: A review of research exploring the links between mobile technology habits and cognitive functioning. *Frontiers in Psychology, 8*, 605. https://doi.org/10.3389/fpsyg.2017.00605
- Simons, D. J., et al. (2016). Do "brain-training" programs work? *Psychological Science in the Public Interest, 17*(3), 103–186. https://doi.org/10.1177/1529100616661983
- Melby-Lervåg, M., Redick, T. S., & Hulme, C. (2016). Working memory training does not improve performance on measures of intelligence or other measures of "far transfer". *Perspectives on Psychological Science, 11*(4), 512–534. https://doi.org/10.1177/1745691616635612

**Additional sources found for new exercises**
- MacLeod, C. M. (1991). Half a century of research on the Stroop effect. *Psychological Bulletin, 109*(2), 163–203. https://doi.org/10.1037/0033-2909.109.2.163
- Treisman, A. M., & Gelade, G. (1980). A feature-integration theory of attention. *Cognitive Psychology, 12*(1), 97–136. https://doi.org/10.1016/0010-0285(80)90005-5
- Wolfe, J. M. (1994). Guided Search 2.0: A revised model of visual search. *Psychonomic Bulletin & Review, 1*(2), 202–238. https://doi.org/10.3758/BF03200774
- Robertson, I. H., et al. (1997). 'Oops!': Performance correlates of everyday attentional failures in traumatic brain injured and normal subjects. *Neuropsychologia, 35*(6), 747–758. https://doi.org/10.1016/S0028-3932(97)00015-8
- Mackworth, N. H. (1948). The breakdown of vigilance during prolonged visual search. *Quarterly Journal of Experimental Psychology, 1*(1), 6–21. https://doi.org/10.1080/17470214808416738
- Rosvold, H. E., et al. (1956). A continuous performance test of brain damage. *Journal of Consulting Psychology, 20*(5), 343–350. https://doi.org/10.1037/h0043220
- Kessels, R. P. C., et al. (2000). The Corsi block-tapping task: Standardization and normative data. *Applied Neuropsychology, 7*(4), 252–258. https://doi.org/10.1207/S15324826AN0704_8
- Berch, D. B., Krikorian, R., & Huha, E. M. (1998). The Corsi block-tapping task: Methodological and theoretical considerations. *Brain and Cognition, 38*(3), 317–338. https://doi.org/10.1006/brcg.1998.1039
- Kirchner, W. K. (1958). Age differences in short-term retention of rapidly changing information. *Journal of Experimental Psychology, 55*(4), 352–358. https://doi.org/10.1037/h0043688
- Owen, A. M., et al. (2005). N-back working memory paradigm: A meta-analysis of normative functional neuroimaging studies. *Human Brain Mapping, 25*(1), 46–59. https://doi.org/10.1002/hbm.20131
- Kane, M. J., et al. (2007). Working memory, attention control, and the n-back task: A question of construct validity. *JEP: Learning, Memory, and Cognition, 33*(3), 615–622. https://doi.org/10.1037/0278-7393.33.3.615
- Jaeggi, S. M., et al. (2008). Improving fluid intelligence with training on working memory. *PNAS, 105*(19), 6829–6833. https://doi.org/10.1073/pnas.0801268105 *(cited for the adaptive procedure only; the transfer claim is contested by Melby-Lervåg 2016 and Simons 2016)*
- Wessel, J. R. (2018). Prepotent motor activity and inhibitory control demands in different variants of the go/no-go paradigm. *Psychophysiology, 55*(3), e12871. https://doi.org/10.1111/psyp.12871
- Rogers, R. D., & Monsell, S. (1995). Costs of a predictable switch between simple cognitive tasks. *JEP: General, 124*(2), 207–231. https://doi.org/10.1037/0096-3445.124.2.207
- Meiran, N. (1996). Reconfiguration of processing mode prior to task performance. *JEP: Learning, Memory, and Cognition, 22*(6), 1423–1442. https://doi.org/10.1037/0278-7393.22.6.1423
- Monsell, S. (2003). Task switching. *Trends in Cognitive Sciences, 7*(3), 134–140. https://doi.org/10.1016/S1364-6613(03)00028-7
- Kiesel, A., et al. (2010). Control and interference in task switching — A review. *Psychological Bulletin, 136*(5), 849–874. https://doi.org/10.1037/a0019842
- Eriksen, B. A., & Eriksen, C. W. (1974). Effects of noise letters upon the identification of a target letter in a nonsearch task. *Perception & Psychophysics, 16*(1), 143–149. https://doi.org/10.3758/BF03203267
- Salthouse, T. A. (1996). The processing-speed theory of adult age differences in cognition. *Psychological Review, 103*(3), 403–428. https://doi.org/10.1037/0033-295X.103.3.403
- Berg, E. A. (1948). A simple objective technique for measuring flexibility in thinking. *Journal of General Psychology, 39*(1), 15–22. https://doi.org/10.1080/00221309.1948.9918159
- Miyake, A., et al. (2000). The unity and diversity of executive functions and their contributions to complex "frontal lobe" tasks. *Cognitive Psychology, 41*(1), 49–100. https://doi.org/10.1006/cogp.1999.0734
- Carpenter, P. A., Just, M. A., & Shell, P. (1990). What one intelligence test measures: A theoretical account of the processing in the Raven Progressive Matrices Test. *Psychological Review, 97*(3), 404–431. https://doi.org/10.1037/0033-295X.97.3.404

**Measurement**
- Ratcliff, R. (1993). Methods for dealing with reaction time outliers. *Psychological Bulletin, 114*(3), 510–532. https://doi.org/10.1037/0033-2909.114.3.510
- Anwyl-Irvine, A., et al. (2021). Realistic precision and accuracy of online experiment platforms, web browsers, and devices. *Behavior Research Methods, 53*, 1407–1425. https://doi.org/10.3758/s13428-020-01501-5
- Bridges, D., et al. (2020). The timing mega-study: Comparing a range of experiment generators, both lab-based and online. *PeerJ, 8*, e9414. https://doi.org/10.7717/peerj.9414

**Without DOI (not peer-reviewed)**
- Okabe, M., & Ito, K. (2008). *Color Universal Design (CUD): How to make figures and presentations that are friendly to colorblind people.* Web guide, J*Fly. Cited only as the source of the stimulus palette.
