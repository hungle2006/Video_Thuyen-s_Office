# Office CI completion bridge

The owner approved a public **minimal status comment** on PRs in this repository. The Office CI workflow's isolated signal job runs after its test job reports success/failure on a same-repository pull request.

- Marker: `OFFICE_CI_DONE v1 <head SHA> <run ID> <attempt>`
- Body: PASS/FAIL and the public GitHub Actions run URL. No secrets, logs, personal data or generated media.
- Rejects stale/closed PRs, fork PRs, missing/invalid run identity and unrecognized test outcomes.
- No checkout or executing project code with its write permission. Only the signal job gets `pull-requests: write`; all other jobs retain `contents: read`. Its official github-script action is pinned by commit. Deduplication uses the exact bot-authored marker.
- A recipient must fetch the exact head, run and job results independently; the signal job can post just before the complete workflow concludes. Wait/recheck rather than claiming a run is complete prematurely. A comment is not permission to merge, deploy, spend or publish.
- The Dot PR-comment subscription must include bots; actual wake delivery is verified separately from successful comment creation. Until a real event is observed, scheduled CI checks remain the fallback.
