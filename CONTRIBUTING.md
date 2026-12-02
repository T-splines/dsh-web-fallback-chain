# Contributing

Thanks for taking a look. This is a small, test-first project.

## Development

Requirements: Node.js 20+.

```bash
git clone https://github.com/T-splines/dsh-web-fallback-chain.git
cd dsh-web-fallback-chain
npm install --no-audit --no-fund   # peer dependencies provide the test imports
npm test
```

The test suite uses only `node --test` and local fixtures; there is no build step. Install
dependencies first: a fresh checkout has no `node_modules`, and the tests import the
declared peer packages.

## Pull requests

- Keep one logical change per commit. Use `feat:` / `fix:` / `test:` / `docs:` /
  `chore:` prefixes and explain *why* in the message.
- Add a regression test for every bug fix. The settings client is tested through a
  real `vm` evaluation, not static string checks.
- Do not add runtime dependencies without discussing it first: the plugin is meant to
  stay install-free inside a DSH profile.
- Update `CHANGELOG.md` for user-visible changes.

## Releasing

Bump `package.json`, fold the `[Unreleased]` section of `CHANGELOG.md` into
`[X.Y.Z]`, commit, tag `vX.Y.Z`, push the tag. `.github/workflows/publish.yml` runs
the tests, checks tag == `package.json` == first `## [` section of the CHANGELOG,
publishes to npm through **OIDC trusted publishing** (no token anywhere), and creates
the GitHub Release. If the version is already on npm (laptop fallback with the Keychain
token), it skips the publish step and still creates the Release.

`publish.yml` is the same file byte for byte in the three `@magic6/dsh-*` repositories;
change it in all three or not at all. If the OIDC exchange answers `404 package not
found`, the npm trusted-publisher record predates immutable subject claims — delete and
re-add it on npmjs.com (that is how `dsh-compaction-policy-engine` went from 404 to 201
on 2026-11-28). The full story of that diagnosis is in `dsh-llm-resilience/CONTRIBUTING.md`.

## Reporting a bug you found

Open an issue on this repository rather than keeping it in a chat log — the
[bug report template](.github/ISSUE_TEMPLATE/bug_report.yml) asks for the four
details that decide most cases. A report with the exact `code`, the platform, the
configuration block and the state file usually gets diagnosed the same day.

If you are sending a fix instead: one logical change per commit, a regression test
that fails without it, and a `CHANGELOG.md` entry.
