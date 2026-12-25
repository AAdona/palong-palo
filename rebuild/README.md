# Palong Palo · Electric Court

The rebuilt app lives entirely in this directory. It uses React, Tailwind CSS, Framer Motion, Vite, Lucide icons and the original doubles scheduler. All fonts, illustrations and sounds work locally.

## Run

Use Node.js 22.12+ and npm. From the original project root run

```sh
cd rebuild
npm ci
npm run dev
```

Open the URL printed by Vite. Run `npm test` for the scheduling, combining, sync, migration, timer, scoring, fees, dashboard and color tests.

For an installable production preview run

```sh
npm run build
npm run preview
```

Serve `dist/` at the root of its own origin. The live site is built by Vercel from every push to `main`: its Root Directory is set to `rebuild`, and `vercel.json` holds the build settings. The `.vercelignore` file is in the folder above. To replace the original canonical URL before building, run `npm run set-url https://your-domain.example` once. The service worker is enabled in the production build on HTTPS or loopback. Let installation finish on the first online visit, then reopen the app to test offline. The development server skips the service worker.

## Courtside

1. Select four or more players, or use **Paste list** for a chat list. Selected players move to the top, in the order you picked them, as soon as you stop tapping. The pencil edits the permanent roster. If one person is in it under two names, use **Combine with…** in the player's rename sheet, or rename one to the other: their games, wins and losses become one record. Court numbers must be unique from 1 to 99.
2. Optional: give players a level (Newbie, Beginner or Intermediate) with **Set player levels**, when adding them, or in **Players** during a session. **Match by level** in setup decides what levels do: *Even teams* makes both teams as equal as it can, *Similar levels* puts the same level on a court, *Off* ignores them. Levels are a preference. A player without a level counts as the average of the others on that court. Games played and rest still decide who is next, and in small groups partners still rotate. A change applies to matches made after it.
3. Choose one to five courts. If you want a countdown, enable **Match timer** and adjust the minutes. The default is 15. Start the session.
4. Tap an assigned name before the game to rest, swap or mark someone out. **Players** also supports late arrivals and returning players. Tap a player in that list for teammate history.
5. Every court is one row on the live screen: its number, the four players on their sides, and one button. Tap **▶** (Start game) when play begins; the row lights up and a clock runs from the saved start time. Tap the **trophy** to pick the winner, which advances play. Tap the court number for the full court, where **Score** adds optional point controls. Neither points nor time selects a winner. When the engine makes new matches, a short reveal shows them; tap to skip, or choose Compact or Off in Settings → Match reveal.
6. Tap a name during play to correct who played. Tap a completed game under **Played** (**Games** on a phone) to correct players or change a result. Clearing a winner requires the original players and court to be available.
7. Use **Finish session**, in **Standings** or with the court settings (the sliders button), for the podium, awards and copyable recap. Unstarted assignments are dropped. Remaining games can still be scored. **Back to games** resumes rotation.
8. **Fees and sobra** adds up the costs, what you collect and what is left over. Open it above **Start session**, with the court settings or on the recap. Set your prices once: they stay. Count the shuttlecocks used and the courts you extended as you go: a new session starts at zero. Everyone who played pays, also when they left early. Someone marked out before their first game does not. The sobra is only shown there, never in the recap you copy.

Use the header speaker for mute and the gear for volume, appearance and personal alerts. **My player on this device** enables a distinct turn chime. Browser notifications are opt-in and depend on device support and permission. The app must be running on the device managing the session. Other devices get no push messages. Mute also silences vibration. Mobile browsers may suppress audio or vibration. Visual labels, the turn banner and messages remain available.

## Data

The original storage keys are read once if available on the same origin. The prices of the original app come along, but not the shuttlecocks that were used. Saves go to `palong-palo.electric.v1` and `electric.theme`. Host, scheme and port determine which data is visible. There are no backup files. To keep a copy, or to use the same data on another phone or browser, sign in with Google. Signed out, clearing the browser's data deletes everything.

### Google account (optional)

Signing in from **Settings** keeps the players, levels, lineup, current session, fees and saved results in a private space for that Google account, and brings them to other phones. The phone's own copy stays the working copy, so everything works signed out and offline. Other phones pick up changes when the app is opened and every 20 seconds while it is on screen. Sound, theme and *My player on this device* stay per device.

- `src/sync.js` combines the phone and the account by comparing both with what they last agreed on, so removed players and cleared results stay removed. If two phones changed the current session, the app asks which one to keep. Of each price, the last one that was set counts. What was used goes with its session. Versions of the app from before there were fees leave them out of the account, which does not remove them.
- `src/cloud.js` is the only file that uses Firebase. It is a separate download, for people who sign in or open Settings.
- `firestore.rules` lets each person reach only their own data. Changing the file does nothing until it is published in the Firebase console.
- Copy `.env.example` to `.env.local` and fill in the web app settings from the Firebase console. Without them, sign-in is hidden. The live site reads the same four values from `.env.production`; they are public settings, not secrets. A new address must be added under **Authentication > Settings > Authorized domains**. `vercel.json` allows the project's `firebaseapp.com` address.
- `npm run test:rules` checks who can open what. It needs Java and the Firebase CLI, and never touches the live database.

### Standings and combined players

**Standings** in the header are calculated from the saved games each time. Totals are never stored, so they cannot disagree with the games. Players need five games to be ranked; the others are listed under *Not ranked yet*. Clearing past results cannot be undone, and also clears them from the Google account when signed in.

Combining two players rewrites the name in the games (`src/names.js`). It is refused when both names played in the same game, because then they are two people. The old name is remembered as `aliases` in the saved data, so a phone that was offline cannot bring it back or split the results again. Versions of the app from before this ignore `aliases`.

## Change the design or rules

The design system, motion rules and component list are in [docs/DESIGN.md](docs/DESIGN.md).


- **Colors** live at the top of `src/style.css`. Edit the dark, light and system-light blocks together. `--fill` is for buttons and whatever is chosen, `--accent` for text, icons and focus rings. Both are lime in the dark theme and court green in the light one, so never use `--lime` in a rule: it glares on white. `tests/theme.test.js` checks this, the contrast, and that both light blocks are the same. The shuttle illustration is in `src/Artwork.jsx`. `src/themeSwitch.js` animates the change of theme.
- **Layout** is `Screen` in `src/ui.jsx`. Every page is exactly as high as the visible screen (`100dvh`) and does not scroll. Only long lists do, each in its own `Box`. `src/viewport.js` makes room for the on-screen keyboard.
- **Sheets** are a stack (`src/stack.js`), so an action never closes the sheet it was made in. In `src/main.jsx`, `act()` and `edit()` take what to do afterwards: stay, go back, or close everything when the screen changes.
- **Rotation** lives in `js/engine.js`. Adjust `WEIGHTS`, `ranking`, `pickOne` and `pickMany` there. Each open court holds at most one assignment. Free players exclude all queued and playing participants. Ranking uses assigned games plus the late-entry adjustment, rest measured in match sequence numbers and small random variation. Balanced selection considers up to seven candidates for one court. Two courts optimize the top eight together. Larger batches fill sequentially. Fresh Partners considers all free players and stays on until Total Shuffle. Total Shuffle ignores past pairings for that shuffle only. Winners never receive scheduling priority. Player levels add `l` per step of difference (`levelCost`); with *Off*, or when nobody has a level, matches are exactly what they were without it.
- **Timer and points** are in `src/model.js` and `src/Live.jsx`. The setup default is in `src/Setup.jsx`. Keep winner selection independent of these controls to preserve the original workflow.
- **Fees** are calculated in `js/fees.js`, with the standard prices at the top. `whoPays` in `src/model.js` decides who is counted. The sheet is `src/Fees.jsx`.
- **Stats and standings** use `js/history.js`, `ranking` in `src/model.js` and `src/Sheets.jsx`. All-time rankings require five games. The best all-time duo needs three games together.
- **Performance and accessibility** use lazy-loaded live views and dialogs, native modal focus handling, motion preferences and transform-based animation. Production precaching is generated from the built assets by `scripts/offline.js`.

## Sound sources and licenses

Every cue is synthesized in `src/sound.js` with Web Audio oscillators. Each layer defines start and end frequency in Hz, duration and delay in seconds, waveform and relative gain. Edit the `cues` table to retune individual effects. No samples, recordings or third-party sound files are used. Audio unlocks on user interaction.

| Cue | Source | License |
| --- | --- | --- |
| Tap | Original sine tick | MIT |
| Join | Original rising two-tone | MIT |
| Leave | Original falling two-tone | MIT |
| Up next and timer expiry | Original two-note bell | MIT |
| Your turn | Original layered four-frequency chime | MIT |
| Start | Original detuned whistle | MIT |
| Point | Original triangle and sawtooth transient | MIT |
| End | Original ascending chord | MIT |
| Invalid action | Original low two-pulse warning | MIT |
| Undo | Original descending tone | MIT |

Instrument Sans and Barlow Condensed use the SIL Open Font License. License files are in `public/`. Lucide icons use the ISC license. The copied app engine and original project assets retain the project's MIT license.
