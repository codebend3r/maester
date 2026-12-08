# Project board setup

Work is tracked on one GitHub Project per feature, which `scripts/sync_features.py` makes and fills (the `🗂️ Feature projects` workflow runs it on every pull request), and the "maester roadmap" board is closed. The rest of this page is how that board is rebuilt if it is wanted again.

The "maester roadmap" board is a GitHub Projects (v2) user project linked to this repo. `scripts/sync_board.py` creates it, links it and adds its fields when it is missing (needs `gh auth refresh -s project`). The Epic, Phase, Size and Priority options come from `scripts/catalog.py`. Fields:

| Field    | Type          | Options                 |
| -------- | ------------- | ----------------------- |
| Status   | single select | Todo, In progress, Done |
| Epic     | single select | E0 to E8                |
| Phase    | single select | M1 to M5                |
| Size     | single select | S, M, L                 |
| Priority | single select | P0, P1, P2              |

Views to add in the UI: a board grouped by Status, a table grouped by Epic, and a roadmap grouped by Phase.
