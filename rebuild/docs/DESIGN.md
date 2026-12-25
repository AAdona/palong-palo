# Palong Palo · Electric Arena

The design system and motion language for the live session app. Chosen from three explored directions (Electric Arena, Courtside Elite, Smash Mode). Arena won: it suits dark sports halls, and lime is the one signal the organizer learns to look for. On a white page lime glares, so in the light theme court green does that job.

## The one rule

**Colour means something, or it isn't there.**

| Colour | Token | Means |
| --- | --- | --- |
| Lime `#C8FF32`. Light theme: court green `#3B6300` | `--fill`, `--accent` | Live, or tap this. A game in play, the primary button, whatever is chosen, team A in the reveal. |
| Cyan `#38D9FF` | `--cool` | Team B. Always the right-hand side of a court. |
| Amber `#FFB547` | `--hot` | Waiting on you. A court whose match is ready but not started, a timer that ran out, a player who is away. |
| Coral `#FF5C65` | `--error` | Errors only. Never a team, never decoration. |
| Carbon / graphite | `--bg`, `--surface`, `--inner` | Everything else. |

Player avatars are neutral initials, not rainbow pastels. Status is never colour alone: every court row has a word (LIVE, READY, WAIT, SHUT), and every player row in Players says *Playing · Court 3*, *Up next · Court 5*, *Resting* or *Away*, with a dot whose shape differs.

The light theme (Settings → Appearance) uses the same roles in darker shades for bright halls. There is no lime in it at all: buttons, chosen options, switches, sliders, the logo and the podium are court green with white, and a game in play is a green court with white lines and white and light blue names. Only the launch and the full-screen reveal are dark, with lime, in every theme.

`tests/theme.test.js` reads the colours from the stylesheet and checks 26 text pairs in each theme. All pass WCAG AA (4.5:1). The tightest are coral on a dark sheet at 5.9:1 and, in the light theme, white on a button under the mouse at 5.2:1. In the light theme, controls and the edges of text fields are at least 3:1. Focus rings are too, in both themes: they are the accent colour, except on the big green court and on messages, where that would not show.

## Type

- **Barlow Condensed 800 italic** (`--display`) is used for court numbers, counts, scores, VS and headlines. It's already bundled locally.
- **Instrument Sans** is used for everything you read or tap. It was kept instead of switching to Inter because it's already bundled, looks almost the same, and avoids a second network font.
- Every number that changes uses `font-variant-numeric: tabular-nums`, so clocks don't jitter.

## Tokens

Everything is at the top of `src/style.css`:

- **Colour:** dark, light and system-light blocks. The two light blocks must be the same.
- **Fills:** `--fill`, `--on-fill`, `--fill-hover` for buttons and whatever is chosen; `--thumb`, `--off`, `--rim` for switches and the edges of text fields. A rule never names `--lime`, so that each theme can choose.
- **Court surfaces:** `--court`, `--court-line`, `--court-next`, `--court-next-line`, and the names on a court in play: `--live-a`, `--live-b`, `--live-mine`.
- **Motion:**

| Token | Value | Used for |
| --- | --- | --- |
| `--t-press` | 100 ms | Button press scale |
| `--t-micro` | 160 ms | Toggles, chips |
| `--t-layout` | 280 ms | Court state colour changes, list moves |
| `--t-screen` | 340 ms | Screen changes |
| `MOVE` in `src/Setup.jsx` | 300 ms | Picked players moving to the top |
| `OPEN` in `src/themeSwitch.js` | 400 ms | A new theme opening from the tapped button |
| Signature | 600–1200 ms | Launch, reveal |
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` | Everything that arrives |
| `--ease-snap` | `cubic-bezier(.3,1.5,.5,1)` | Impacts (the VS stamp) |

## Layout

Every page is exactly one screen: as high as the visible part (`100dvh`, less than `100vh` while a phone shows its address bar), with nothing below the edge. Every page is a `Screen` (`src/ui.jsx`): the header stays at the top, the main action or the tabs stay at the bottom, and the page fills what is between them.

- Only long lists scroll, each in its own `Box`. It fades out at the bottom while there is more. A list that fits is not cut off, so players can fly from one list to another.
- **Wide screens** show the parts of a page side by side: players and courts, the courts with Resting and Played, the recap in three columns. A screen that is higher than it is wide, or up to 1000 px wide, has Resting and Played under the courts, and the recap in two columns.
- **Names** are never broken in two: a column that would be too narrow for a word of 12 letters gives up something else first.
- **Phones** (up to 800 px wide) choose a part with `Tabs`: Players or Courts on setup, and Podium, Standings, Awards or Games on the recap. The live page keeps the courts and Resting in view, and Games is a sheet. A part that is not shown is hidden with the class `off`, never removed.
- Court rows share the height there is, from 90 px to 190 px each.
- When room is short, extras give way first: the text under the title, the counts, how many pairs have met, and below 600 px the title. The controls never do.
- The middle itself scrolls when even that does not fit: a phone on its side, text at 200%, an open keyboard.

- While someone types, `src/viewport.js` shrinks the app to the part above the on-screen keyboard. It does nothing while the page is zoomed in, so people can still pan.
- Below 500 px of height (a phone on its side) the header and the bar are slimmer. That is too low for a whole page, so there the page scrolls.
- On paper everything prints, not just the visible part.

## Sheets

Sheets are a stack (`src/stack.js`). An action never closes the sheet it was made in.

- Lists (roster, players, games, courts, fees, settings, standings) stay open after a change. On a phone they are as high as the screen, or as the part above the keyboard. The other sheets are one short step and stay near the thumb.
- A single step (rename, confirm, swap, pick a winner) goes back to where it was opened, at the same scroll position. Covered sheets stay mounted, so nothing that was typed is lost.
- *Back* appears when there is a sheet underneath. X, Escape and a tap outside close all of them.
- Starting, finishing or discarding a session changes the screen, so that closes everything.
- If another phone removes the subject of a sheet, that sheet and the ones on top of it close.

## Signature components

| Component | Where | What it does |
| --- | --- | --- |
| **Court row** (`CourtRow`) | `src/Live.jsx` | A mini court: number and state word, four names in their real sides, net line, and a clock plus one action. Five rows fit a 390 × 844 phone with the counts above them. Tap a name to rest, swap or correct; tap the number for the full court sheet (scoring, big court). |
| **Glance strip** (`Glance`) | `src/Live.jsx` | Playing, Up next, Resting, Away. The numbers roll when they change. |
| **Ready banner** | `src/Live.jsx` | Names every court waiting for *Start game*. |
| **Matchmaking reveal** | `src/Reveal.jsx` | Plays when the engine makes matches: names lift, teams slide in from their sides, court lines draw, VS stamps in, the court number rises, and an impact ring finishes it. |
| **Launch** | `src/Launch.jsx` | Court lines draw, a shuttle flies a clear (a true quadratic arc, nose along its path) with a lime trail, and the wordmark lands. |
| **Box score** | `src/Live.jsx` (`Podium`) | The session recap's totals count up from 0 to the real figure. |
| **List box** (`Box`) | `src/ui.jsx` | Scrolls and fades only when its list does not fit. |
| **Bench** | `.bench` | Resting players as compact pills showing their games played. Players fly between bench and court via shared layout ids. |
| **Win sweep** | `.sweep` | A band in the accent colour crosses the court row when a winner is recorded. |
| **Picked first** (`useOrder`) | `src/Setup.jsx` | Picked players slide to the top of the setup list, in the order they were picked. Only what is shown changes, never the saved roster. |
| **Standings** (`AllTime`) | `src/Sheets.jsx` | Everyone with five games, ranked; the others under *Not ranked yet* with their wins and losses. |
| **Fees and sobra** | `src/Fees.jsx` | What was used, the sums, then the prices, so the sobra stays in view above the keyboard. No colour and no display type: it is money, not a score. Below zero it says *Short by* instead of using a minus or red. The focus ring goes around a whole price field, because around the amount it would cover the name. |
| **Google account** | `src/Sheets.jsx` (`Account`) | First in Settings. Status is an icon plus words: neutral when synced, amber when waiting or needing an answer, coral only when syncing failed. |
| **Level bars** | `src/ui.jsx` (`LevelBars`) | One to three bars for Newbie, Beginner, Intermediate. Always neutral, never lime, and always written out in words beside the control. Shown in setup, *Edit roster* and *Players* only, never on the courts or the recap. |
| **Countdown** | `CourtRow` | With a match length set, the row counts down, turns amber at *Time*, and chimes once when it reaches zero. |

## Motion rules

1. **State first, animation second.** Every action saves before anything moves. The reveal is computed by comparing the saved state before and after (`freshMatches`), so it can only show real engine results. Dismissing it, missing it or turning it off changes nothing.
2. **Never wait on an animation.**
   - The reveal closes on any tap and on its own after 2.3 s plus 0.16 s per match (about 3.1 s for a 5-court start).
   - The launch closes on any tap, plays at most once per browser session, and lasts about 1.35 s.
   - *Undo* cancels a reveal, and the Undo toast sits above it. After the toast goes, the Undo button on the live screen still takes back the last game action. Opening a sheet or changing a setting does not use it up.
   - Sheets stay open after each change and confirm it inside the sheet, with Undo.
   - A list never moves under a finger. Picked players move 400 ms after the last tap, and not while a finger is down or the list scrolls.
   - A new theme opens from the button that was tapped. A tap in the meantime ends the animation and still counts. Phones that cannot do this fade the surfaces instead.
   - A second tap within 0.7 s of *Start game* is ignored, so a double tap can't open the winner sheet.
3. **Three reveal modes** (Settings → Match reveal):
   - *Full*, the default.
   - *Compact*: a top banner that never blocks taps.
   - *Off*.
   - Compact is used automatically when a sheet stays open, or when the phone asks for reduced motion.
4. **Reduced motion:**
   - The launch is skipped.
   - The reveal is compact.
   - Framer Motion drops transforms (`MotionConfig reducedMotion="user"`).
   - The global CSS rule removes keyframe animations, confetti and the shuttle.
   - The count-up shows the final figure straight away.
   - Picked players and a new theme are in place at once.
   - Screen readers hear each reveal through a live region that is always mounted.
5. **Cheap to run:**
   - Movement uses transform and opacity. The one exception is the glow on a READY court's Start button, which animates box-shadow for three beats and then stops.
   - One shared 1 s tick drives every clock.
   - There are no blur filters; the dialog backdrop is a plain dim.
   - Clocks always compute from saved start times, so backgrounding the phone can't make them drift.
   - The count-up has a safety timer, so it always lands on the true number even if animation frames never run.

## What the redesign did not change

- **The scheduling engine** (`js/engine.js`). Player levels were added to it later; with *Off*, matches are exactly what they were.
- **Storage keys and migration.** Backup files were removed later: Standings took their place, and a Google account keeps the copy.
- **Every feature of the rebuild** is still reachable:
  - Scoring and the full court are in the court sheet (tap a court number).
  - Open/close per court moved to *Courts & session*.

## Large text and offline

- **Large text:** checked with every piece of text scaled to 130% and 160%, which is how phone text-size settings behave.
  - Nothing clips and the page never scrolls sideways.
  - Long names end in "…".
  - The setup roster drops from three columns to two (its column width is set in `em`).
  - The tabs of a page wrap to a second line.
  - Panel headings let their links wrap to a second line.
  - The court clock column grows for hour-long games (1:12:08).
  - The setup title keeps a background-coloured halo where it crosses the shuttle artwork.
  - Left: at 160% text the wordmark is cut at the right edge rather than overlapping the header buttons.
  - At 200% with the fixed layout: every control can still be reached, and the buttons in the bottom bar wrap. The labels of the four counts are cut.
- **Page zoom:** newer Android Chrome applies the system font size as page zoom, which narrows the page (150% on a 390 phone is 260 CSS px).
  - Checked at 260 px wide: the roster uses two columns below 540 px.
  - Below 280 px the header swaps the wordmark for the logo mark.
- **Offline:** checked in headless Edge with the network cut (the same switch as DevTools' Offline). After one online visit the app reloads fully, starts a session and opens court sheets with no network.

## Tests

`tests/arena.test.js` covers the new pure helpers (`glance`, `elapsed`, `clockText`, `waitingOnYou`, `freshMatches`). It also runs three 400-step simulated sessions (8 players on 2 courts, 23 on 4, 30 on 5) with random finishes, players leaving, returning and arriving late, and shuffles. After every step it checks:

- no player is double-booked;
- the counts agree with the engine;
- the reveal only ever shows new, unstarted matches, and resuming a session never replays old ones;
- the ready banner names only unstarted courts.

`tests/undo.test.js` covers Undo, and checks that no animation in `style.css` shares a name with one of Tailwind's, which would silently replace it.

`tests/names.test.js` and `tests/sync.test.js` cover combining players, also with a phone that was offline. `tests/fees.test.js` covers the sums, who pays, and prices from the original app. `tests/stack.test.js` covers the sheets and `tests/theme.test.js` the colours.

`npm test`: 178 tests, all passing.

## Screens

`docs/screens/` holds before and after captures of the redesign. They are older than the green light theme and the fixed bar at the bottom:

- **Before:** `before-shipped-live390.jpg`, the shipped app with 30 players on 5 courts. About 2.5 courts fit on one screen.
- **After, live view:** `after-live390.png` (the same scenario, all five courts and the counts on one screen), `after-timers390.png` (15-minute games, one over time), `after-light390.png`, `after-w320.png`, `after-w768.png`, `after-w1280.png`.
- **After, setup:** `after-setup360.png` (three columns on a small phone; a check replaces the initials when picked, so selection isn't colour alone).
- **After, large text (160%):** `after-large-text-live.png`, `after-large-text-setup.png`.
- **After, page zoom (260 px wide):** `after-zoom260.png`.
- **After, offline:** `after-offline.png` (reloaded with the network cut).
- **After, reduced motion:** `after-reduced-motion.png` (no launch; the reveal is the compact banner).
- **After, motion and recap:** `after-reveal-session-start.jpg`, `after-reveal-next-match.jpg`, `after-recap.jpg`.
