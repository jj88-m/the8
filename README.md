# The 8 — Home Workout

A home-screen workout app built around 8 calisthenics movements: pull-ups, rows, push-ups, dips, pike push-ups, squats, split squats and RDLs.

- Guided workouts with voice cues (Kokoro "Heart" voice), rest timers and a pause button that freezes every timer
- Day 1 max-rep test that sets your starting level for each move
- Progression ladders with level-up suggestions
- Rotatable 3D demo of every exercise (three.js)
- Works offline and installs to the home screen (PWA)

The site files are at the repo root. `source/` holds the editable sources and `build.py`.

## 3D anatomy model credit

The 3D anatomy figure (`model/anatomy.bin`, `model/anatomy.json`) is derived from
**BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International**
(https://creativecommons.org/licenses/by/4.0/; source: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/).
Changes: selected surface muscles and bones, simplified meshes, head and hands/feet cut from the skin layer and smoothed,
and rigged to a 14-bone skeleton. The processing scripts are in `source/model-pipeline/`.
