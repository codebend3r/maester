# Project board setup

Work is tracked on one GitHub Project per feature, which `scripts/sync_features.py` makes and fills (the `🗂️ Feature projects` workflow runs it on every pull request); `scripts/features.py` names the features. A project is made and linked to the repo the first time one of its pull requests is synced (needs `gh auth refresh -s project` locally, the `PROJECTS_TOKEN` secret in CI). Each project keeps GitHub's default Status field: Todo, In Progress, Done.
