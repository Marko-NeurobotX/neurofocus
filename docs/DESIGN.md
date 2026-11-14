# NeuroFocus — design exploration and system

This document records the product definition, the three visual directions we
considered, the direction we chose, and the resulting design system. It is the
reference for anyone adding a screen.

## 1. Product definition

**What it is.** A calm, private tool that helps people structure focus time,
notice what pulls their attention away, and practise short attention exercises.

**What it is not.** A medical device, a diagnostic test, or a treatment for any
attention disorder. NeuroFocus never claims to "reset dopamine", "rewire" the
brain, or produce general cognitive improvement. Exercise scores describe
performance on that exercise, on that day, and nothing more.

**Primary job.** Help a student or young professional start a focused block of
work in under ten seconds, and afterwards see honestly how it went.

### Users and journeys

| Person | Situation | Journey through NeuroFocus |
| --- | --- | --- |
| Student before an exam | Phone keeps pulling them away while studying | Onboarding → sets goal "studiranje" → Duboki fokus 45 min → logs two phone urges → summary shows where attention broke |
| Junior developer | Long tasks fragmented by notifications | Dashboard → Start → logs "Obavještenje" interruptions → Napredak shows notifications are the top trigger → turns off notifications |
| Someone reducing scrolling | Opens social apps on autopilot | Digitalni balans → logs urges as they happen (trigger + whether they resisted) → daily insights show the evening boredom pattern |
| Curious learner | Wants a short break that isn't scrolling | Kognitivni trening → Stroop (2 min) → result compared only with their own previous attempts |

## 2. Information architecture

```
/                      Dobrodošlica (welcome)
/onboarding            4 steps: uvod → ciljevi → privatnost → spremno
(app shell)
  /dashboard           Početna — greeting, start focus, today, exercises, recent
  /focus               Duboki fokus — setup → running → summary
  /training            Kognitivni trening — library
    /memory-grid       Memorijska mreža
    /stroop            Stroop izazov
    /go-no-go          Go / No-Go
  /balance             Digitalni balans — urge log, journal, daily insights
  /insights            Napredak i uvidi — history, trends, patterns
  /settings            Podešavanja — theme, accessibility, language, data
```

Navigation: a quiet left rail on desktop (≥1024px). On mobile it becomes a bottom
bar with five destinations, and Settings moves to the top bar. A running focus session follows the user
as a small pill in the shell, so leaving the timer never loses it.

## 3. Three visual directions

### A. Grafit (paper and graphite)
Cool white paper, graphite ink, a single ink-blue accent, generous margins,
everything typeset like a well-kept notebook.
*Strength:* very calm. *Risk:* drifts toward the generic "clean SaaS" look and
says nothing specific about attention.

### B. Jezero (lake)
Palette drawn from still water and limestone: mist grey-green ground, deep lake
green as the only accent, a muted reed ochre reserved for distractions.
Rounded but not bubbly. Text-first, few containers.
*Strength:* restful, specific, distinctive without being decorative; the reed
colour gives distractions a meaning rather than an alarm. *Risk:* green can feel
"wellness app" if overused — it must stay rare.

### C. Instrument
A precision-tool aesthetic: tick marks, scales, tabular numerals, dense
information, neutral greys with a signal amber.
*Strength:* honest and measurable. *Risk:* clinical; too close to a medical
device, which we explicitly are not.

## 4. Recommended direction: **Jezero, with one instrument**

We take B as the visual identity and borrow exactly one element from C: the
**attention ring**. The focus timer is a ring of 60 fine ticks that empties as
time passes. Every logged distraction leaves a small ochre notch on the ring at
the moment it happened. The same motif appears flattened as an **attention line**
in session history and on the dashboard. That is where all the boldness goes;
everything around it stays quiet.

Review against generic defaults (what we changed and why):
- *Rejected* a cream background with a serif display: that is the most common
  generated look, and serif type doesn't suit an app used daily.
- *Rejected* dashboard card grids: we group content with whitespace and hairline
  dividers (`divide-y`), and use a surface container only where elevation means
  "this is the primary action".
- *Rejected* ALL-CAPS eyebrows, `→` link suffixes, and numbered `01/02/03`
  markers. Numbering appears only in onboarding, which really is a sequence.
- *Rejected* perpetual micro-animation (the Taste skill's default intensity):
  the product's purpose is calm, so motion only answers user actions.

## 5. Colour and typography

### Colour tokens (semantic, defined in `src/app/globals.css`)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` mist | `#F2F4F2` | `#0F1513` | Page ground |
| `--surface` | `#FBFCFB` | `#151D1A` | Raised primary areas, inputs |
| `--surface-2` | `#E8ECE9` | `#1B2522` | Subtle fills, tracks |
| `--ink` | `#17201D` | `#E4EBE8` | Primary text |
| `--ink-muted` | `#55625D` | `#97A59F` | Secondary text (≥4.5:1 on bg) |
| `--line` | `#D8DFDB` | `#26322E` | Hairlines |
| `--accent` lake | `#2C6658` | `#7DBBAA` | The one accent: primary actions, focus time |
| `--accent-ink` | `#FFFFFF` | `#0F1513` | Text on accent |
| `--reed` | `#9A6A1F` | `#D7A657` | Distractions only — never decoration |
| `--danger` | `#A23B32` | `#E58A80` | Destructive confirmations |
| `--chart-mine` | `#1F7560` | `#4FB393` | User data marks in charts (slightly more chroma than `--accent` so bars don't read grey; checked with the dataviz palette validator) |

Charts: one series colour plus texture. User data is solid `--chart-mine`;
demo data is a 135° hatch. Lines are straight segments (no smoothing that
invents values between attempts). Every chart has a text label, a legend when
two sources are shown, and Insights offers a table view.

A high-contrast preference darkens `--ink-muted` and `--line`. Demo data is
always drawn with a hatched pattern or a dashed outline, never just a lighter
tint, so the distinction does not rely on colour alone.

### Typography

**Onest** (Google Fonts, variable) for everything. It is a humanist grotesk
built for interfaces, and it covers Latin Extended (č ć š ž đ) **and Cyrillic**,
which matters for a Montenegrin product that may later offer Ćirilica.
Numbers use `tabular-nums` so timers and metrics don't jitter.

Scale (rem): 0.8125 · 0.875 · 1 · 1.125 · 1.375 · 1.75 · 2.25 · 3 · (timer 4.5–6).
Headings use weight 500–600 with slight negative tracking, not size alone. Body
line length is capped at ~65ch.

## 6. Responsive component strategy

- **Breakpoints:** single column below `md` (768); two-column compositions from
  `lg` (1024), where the sidebar appears.
- **Shell:** `AppShell` renders `SideNav` (lg+) or `TopBar` + `BottomNav` (<lg).
  Bottom nav respects `env(safe-area-inset-bottom)`.
- **Primitives** (`src/components/ui`): `Button`, `IconButton`, `Segmented`,
  `Switch`, `Field`, `Dialog` (native `<dialog>`), `Tag`, `Notice`. They follow
  shadcn/ui's API conventions (variant props, `cn()` merging), so swapping in
  shadcn components later is mechanical. We pulled in no shadcn component this
  phase: native `<dialog>` and a button-based switch covered our needs with
  less code.
- **Touch targets** ≥ 44px. Exercises use large response buttons and also
  support keyboard input.
- **Motion:** 150–220ms opacity/transform transitions on user actions only. Under
  reduced motion (system or in-app setting) all transitions drop to 0ms and the
  ring updates without easing.

## 7. Implementation milestones

1. Foundation — tokens, fonts, theme without flash, i18n dictionary, domain types.
2. Data layer — repository interface, localStorage adapter, seeded demo fixtures, store hooks.
3. Shell and navigation — sidebar, bottom nav, active focus pill.
4. Onboarding and dashboard.
5. Deep Focus — timestamp-based timer engine, distraction logging, summary.
6. Cognitive training — library, three playable exercises, results.
7. Digital Balance and Insights — journal, charts, demo/actual distinction.
8. Settings — theme, accessibility, language structure, export/delete.
9. QA — lint, types, unit tests, build, browser checks at 375/768/1280.

## 8. Phase 2: colour inside exercises

The app shell stays calm: lake green and reed only. Richer colour appears only
**inside running exercises**, where it serves the task:

- **Category markers** (`--cat-attention`, `--cat-memory`, `--cat-control`,
  `--cat-speed`) are always paired with a glyph shape (circle, square,
  triangle, diamond) and are used only as small markers. Memory and control
  exercises reuse their category hue for the active stimulus (lit grid cell,
  go circle).
- **Stimulus tones** (`--tone-0…6`) are the Okabe–Ito palette. When
  `preferences.stimulusPatterns` is on, `Shape` renders tones as fill patterns
  instead (solid, outline, stripes, dots, grid, half, hatching).
- **Stroop inks** (`--stroop-*`) use prototypical colour names, because the
  colour itself is the stimulus.
- Each exercise in the library has a glyph drawn from its own stimuli instead
  of a generic icon.
- Feedback always pairs an icon and a word ("Tačno" with a check, "Netačno"
  with an X) with colour.
