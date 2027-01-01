# LOOP dependency security audit — 2027-01-01

## Scope and method

Audited the exact dependency graph in `package-lock.json` using Node.js 22 / npm 10.9.9 and `npm audit --json` in GitHub Actions. This is a dependency advisory inventory, not evidence that LOOP is exploitable in production. Reachability and runtime exposure still need review.

## Results

- 12 reported vulnerabilities: 0 critical, 4 high, 8 moderate.
- The audit is against the locked dependency graph; do not infer that all affected code is shipped to production or reachable by untrusted input.

### High severity

| Package | Reported affected range | Audit fix signal | Notes |
|---|---|---|---|
| `css-select` | `<=6.0.0` | No automatic fix | Associated with vulnerable selector/parser dependencies. |
| `domutils` | `<=4.0.2` | No automatic fix | Multiple denial-of-service and recursion advisories. |
| `node-forge` | `<=1.4.6` | Fix available | Advisories include certificate validation and TLS/PKI handling issues. |
| `ws` | `7.0.0–7.5.15` | Fix available | WebSocket denial-of-service advisories. |

### Moderate severity

| Package | Reported affected range | Audit fix signal | Notes |
|---|---|---|---|
| `@expo/fingerprint` | `>=0.11.12-canary-20250303-4dba60e` | Suggested Expo 52 downgrade | Do not apply; it is incompatible with this app's Expo SDK 58 line. |
| `@isaacs/nonrecursive-glob-match` | `1.0.1–1.1.10` | Fix available | Minimatch DFA cache retention advisory. |
| `css-what` | `2.0.0–8.0.0` | No automatic fix | Selector injection/escaping and deeply nested selector stack exhaustion advisories. |
| `expo` | `>=53.0.0-canary-20241211-61c49bd` | Suggested Expo 52 downgrade | The suggested fix is a major downgrade and must not be applied. |
| `lucide-react-native` | `*` | No automatic fix | Inherited from the flagged `react-native-svg` dependency. |
| `minimatch` | `7.0.0–11.0.24` | Audit suggests Expo downgrade | Address through compatible parent/transitive dependency updates, not an Expo downgrade. |
| `react-native-svg` | `>=10.1.0` | No automatic fix | Audit associates this dependency with the flagged CSS selector chain. |
| `ua-parser-js` | `<=0.7.41` or `1.0.1–1.0.41` | Fix available | Polynomial regular-expression denial-of-service advisory. |

## Recommended remediation sequence

1. **Low-risk transitive updates first:** determine the dependency paths and compatible patched releases for `node-forge`, `ws`, `ua-parser-js`, and `@isaacs/nonrecursive-glob-match`. Prefer updates that remain within existing parent-package semver ranges.
2. **Expo chain:** inspect the exact `@expo/fingerprint` / `minimatch` dependency path. Do not downgrade Expo 58 to Expo 52. Check whether a supported SDK 58 patch release resolves the chain; otherwise document the upstream blocker.
3. **React Native SVG / CSS chain:** inspect the exact paths for `css-select`, `css-what`, and `domutils`. Check upstream releases and Expo SDK 58 compatibility before changing `react-native-svg`. Avoid npm overrides until the resulting tree and runtime behavior are verified.
4. **Validate in isolation:** use a dedicated dependency-remediation branch, update the lockfile reproducibly, then run `npm ci`, `npm audit`, `npx expo install --check`, TypeScript, lint, Deno checks, and the PostgreSQL integration workflow.
5. **Review reachability and deployment impact:** classify remaining advisories by whether vulnerable code is included in shipped bundles, build tooling only, or server/runtime paths. Keep unresolved advisories documented.

## Explicit exclusions

- Do not run `npm audit fix --force`.
- Do not downgrade the Expo SDK.
- Do not apply broad npm overrides without verifying compatibility.
- Do not merge or deploy dependency changes as part of this audit.

## Remediation branch status

A separate branch, `security/dependency-remediation`, has been created from the provider-routing work branch. It does not alter the provider-routing branch or its open pull request.

The locked versions confirmed during dependency-path inspection include:

| Package | Locked version |
|---|---:|
| `node-forge` | 1.4.5 |
| `ws` | 7.5.14 |
| `ua-parser-js` | 0.7.41 |
| `@isaacs/nonrecursive-glob-match` | 1.1.10 |
| `css-select` | 5.2.2 |
| `css-what` | 6.2.2 |
| `domutils` | 3.2.2 |
| `minimatch` | 10.2.6 |
| `@expo/fingerprint` | 0.22.0 |
| `react-native-svg` | 15.16.0 |

CI now prints `npm explain` dependency paths for the affected packages. Dependabot is configured to open grouped weekly patch/minor npm update PRs, providing a controlled route to compatible updates without forcing major framework changes.

**Current state:** no dependency versions or lockfile entries have been changed yet. The next step is to review the actual dependency paths and proposed Dependabot updates, then test each compatible remediation in isolation. The CI workflow runs the vulnerability inventory and dependency-path report on this branch.
