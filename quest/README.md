# Life Quest

JJ's life as an RPG: goals become quests, habits become stats (STR INT DEX AGI CHA VIT WIS LUK), duty days earn Gold.
Live: https://jj88-m.github.io/the8/quest/ (Safari → Share → Add to Home Screen).

- Lives inside The 8's site on purpose: same origin, so it reads The 8's data (`the8.state.v1`) for workouts, move levels, loads, tape measures, sleep/steps/protein and the duty calendar.
- Own data: `localStorage['lifequest.v1']` (all players on the phone). Export/import in More → Settings.
- `data.js` = the world (stats, actions, quest lines, quests, achievements). `app.js` = engine + UI.
- Voice: Kokoro af_heart clips in `audio/`, made by `tools/voice_gen.py`.
- After changing files: `python3 quest/tools/build_sw.py`, then `node quest/tools/check.mjs` (also runs in GitHub Actions).
