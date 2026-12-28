# 001-05 Repo safeguards

- **Status:** In Progress
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

Broken or vulnerable changes cannot reach `main` unnoticed, and dependency updates arrive as a few grouped
pull requests.

## Steps

1. [ ] Group the Dependabot updates: `quarkus`, `backend` (the other Maven dependencies, minor and patch only)
   and `actions` → verify: after the merge, Insights → Dependency graph → Dependabot shows no config error
2. [x] Run the backend tests on every pull request, as a job named "Backend tests"
   → verify: green under that name on the pull request that adds this plan
3. [ ] Manual, after the merge: a ruleset for `main` that requires a pull request (0 approvals, there is one
   developer) and the "Backend tests" check, and blocks force pushes and deletion
   → verify: a direct push is refused, and a pull request that changes only docs can be merged
4. [ ] Manual: turn on Dependabot alerts and security updates → verify: both show as enabled
5. [ ] Manual: turn on CodeQL default setup for Java and GitHub Actions → verify: the first scan finishes

## Notes

- Required checks are matched by job name, so renaming the job means changing the ruleset too. The frontend
  job needs a different name; [001-04](04-frontend-shell.md) calls it "Frontend checks".
- Pull requests have no path filter. A required check that a path filter skips never reports, and the pull
  request stays blocked.
- Major Maven updates outside Quarkus come as separate pull requests, because each needs its own look.
- Nobody has checked yet whether CodeQL supports Java 25.
- Dependabot's first two Maven runs failed because the prototype's Maven wrapper used the `source` type, which
  wrapper 3.4.0 no longer supports. The wrapper is now `only-script`. Step 1 counts as verified once a Maven
  run on `main` succeeds.
- npm joins Dependabot in [001-04](04-frontend-shell.md). Until `/frontend` exists, it would only report an error.
