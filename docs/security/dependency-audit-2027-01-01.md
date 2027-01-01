# LOOP dependency security audit — 2027-01-01

## Scope and method

Audited the locked npm dependency graph with `npm audit --json` in GitHub Actions on Node.js 22 / npm 10. This is an advisory inventory, not proof that every affected package is shipped or reachable from untrusted input. Runtime reachability and build-only exposure still require review.

## Remediation result

The compatible transitive refresh completed on branch `security/dependency-remediation` and committed as `c1eac84` (`chore(security): refresh compatible transitive dependencies`).

- Before refresh: 12 advisories — 4 high, 8 moderate, 0 critical.
- After refresh: 8 advisories — 2 high, 6 moderate, 0 critical.
- The refreshed lockfile installed successfully with `npm ci`.
- Compatible updates include `node-forge@1.7.0`, `ws@7.5.16`, `ua-parser-js@0.7.42`, `ua-parser-js@1.0.42`, `@isaacs/nonrecursive-glob-match@1.1.15`, and `minimatch@11.0.33`.
- Expo 58 was retained; no forced fixes, SDK downgrade, broad overrides, or production changes were made.

The quality workflow that ran alongside the refresh passed its TypeScript, lint, Expo compatibility, Deno type-check and AI/moderation tests (32 tests passed). That run checked the pre-refresh revision; a fresh quality run against `c1eac84` is still required before this remediation is considered verified.

## Remaining advisory work

The post-refresh audit reports 2 high and 6 moderate advisories. The remaining dependency paths include the React Native SVG selector chain (`react-native-svg`, `css-select`, `css-what`, `domutils`) and Expo / minimatch-related advisories. The current evidence does not justify forcing a major upgrade or downgrading Expo.

Next steps:

1. Capture the complete post-refresh `npm audit --json` advisory details and exact dependency paths.
2. Determine whether each affected package is build-only, bundled, or reachable at runtime.
3. Inspect Expo SDK 58-compatible upstream releases for the SVG/CSS dependency chain.
4. Apply only compatibility-verified updates in this isolated branch.
5. Run a fresh complete CI suite on the latest branch head, including install, audit, Expo compatibility, TypeScript, lint, Deno checks/tests and database integration tests where applicable.
6. Keep unresolved advisories documented with owner, exposure and upstream blocker.

## Explicit exclusions

- Do not run `npm audit fix --force`.
- Do not downgrade the Expo SDK.
- Do not apply broad npm overrides without verifying the complete dependency tree and runtime behavior.
- Do not merge or deploy dependency changes as part of this audit.

## Branch and production status

The work is isolated on `security/dependency-remediation`, with draft PR #9. No production dependency install, migration, deployment, secret change, or paid resource was performed. PR #9 remains unmerged.

The PR is not release approval. Merge only after review of the complete advisory report, fresh CI on the latest head, and compatibility validation.
