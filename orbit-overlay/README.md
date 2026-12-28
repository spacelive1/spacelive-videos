# Orbit auto-upgrade overlay

Set up on 27 Dec 2026 (the user asked for "Auto Upgradation of skill": applied automatically; daily since 28 Dec 2026).

- The daily scheduled task **"Orbit auto-upgrade (daily)"** (1:17 p.m. IST) improves the Orbit video skill (weak spots seen in
  last week's videos, new animations, 3D realism, render speed), tests the result, and stores the files it
  changed here (`files/`, listed with their checksums in `manifest.json`; the log is `OVERLAY.md`).
- Every video run (daily Short, weekly long video) copies the saved skill, runs setup, then
  `python3 orbit-overlay/apply.py apply ~/orbit-engine` and `python3 orbit-overlay/apply.py smoke ~/orbit-engine`;
  if the smoke test fails it runs `revert` and makes the video with the saved skill.
- If the user saves a newer skill, an overlay built on the old one is skipped as a whole (never half-applied),
  and the next upgrade run rebuilds it on the new skill.
- To switch the upgrades off at once: delete `manifest.json` (or pause the upgrade task).
- Nothing secret goes in here (this repository is public): `apply.py` never stores nasa_key.txt.
