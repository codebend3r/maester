"""The nightly job that keeps Sonarr, Radarr and Lidarr in a good state: `python -m sparrow.nightly`.

For each instance it repairs invalid paths (`paths.py`) and the root folders of
Radarr's collections (`collections.py`), files Seerr's requests from the staging
folder into the libraries (`organize.py`, by `classify.py`'s rules), and unmonitors
what is downloaded (`untrack.py`). Then it has Raven fully rescan every library
(`raven.py`) and writes a report (`report.py`). It runs from
`.github/workflows/arr-nightly.yml` on the self-hosted runner labelled `arr`, since
the arrs are on the home network.
Everything goes through the arrs' own APIs, never a mount.
"""
