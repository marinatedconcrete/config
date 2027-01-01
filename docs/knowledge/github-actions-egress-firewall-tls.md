---
title: The GitHub Actions egress firewall terminates TLS, so clients cannot validate the origin server certificate
type: reference
layer: project
state: approved
tags: [repo:marinatedconcrete/config, github-actions, egress-firewall, tls]
source: "github-early-access/actions-native-egress-firewall, marinatedconcrete/config#1285, #1306, #1307, #1308, #1311, #1312, #1356"
scope:
  paths:
    - .github/egress-firewall.yaml
    - .github/workflows/coverage-gate.yml
    - .github/workflows/image-devcontainer-base.yml
    - .github/workflows/labeler.yml
    - .github/workflows/nightly.yml
    - .github/workflows/pr-metrics.yml
    - .github/workflows/release-please.yml
    - .github/workflows/semantic-commits.yml
  labels: [area/ci, area/dev-tooling]
  lanes: []
---

The native egress firewall terminates TLS at the egress boundary. It gives each run a per-run certificate. A client cannot validate the origin server certificate with its standard trust stores. This entry documents how the firewall works today, what is missing, and how to configure it.

## How it works today

The firewall runs outside the runner VM. It inspects DNS and HTTP/HTTPS traffic. It cannot be bypassed even with root access inside the runner.

A job uses the firewall when it selects the label `ubuntu-24.04-firewall`. The firewall reads `.github/egress-firewall.yaml` on the ref that triggers the run. The file must stay in `.github/`, not in `.github/workflows/`. The name is case sensitive. Each firewall job must hold a permission block that grants `contents` read access. A job-level block replaces the workflow-level block, it does not add to it. A job with no `contents` read access runs without any policy, with no warning. One permission scope holds one value, so the value must be the highest one that the job calls for. `contents: write` grants write access and no read access.

The policy file has a `mode` field and an `allow` list. The default `allow` covers `github.com`, `*blob.core.windows.net`, `codeload.github.com`, and `*actions.githubusercontent.com`. The two starred entries are GitHub-managed defaults, not user-configurable wildcard patterns. The firewall expands them to matching URLs returned by the GitHub `/meta` endpoint, so the allowed set cannot escape GitHub-controlled endpoints. Those entries must not be read as suffix wildcards that allow every Azure Blob endpoint. Set `no-default-urls: true` to drop the defaults. Then list every endpoint the workflow needs.

| Mode      | Behavior                                                                                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `log`     | Records traffic. It does not block anything intentionally. The proxy sits inline, so a proxy-generated 4xx can fail a request (early access issue #14).                                    |
| `audit`   | Allows traffic. Marks requests outside the list with `wouldBlock=true`. Use it to review what enforcement would block.                                                                     |
| `enforce` | Blocks and logs disallowed traffic. A denied request fails in the step as a failed connection or request error. The run summary identifies the denied traffic and the rule that denied it. |

Events are surfaced in the run summary and as a workflow run artifact. An event has the binary name without flags or environment variables, and the URL without query arguments or fragments. Do not put secrets in command names or URL paths.

## What is not available yet

The early access program has no TLS passthrough mode. The firewall terminates TLS and re-establishes it to the destination. This termination supports host-level and URL-level rules. It is also why the client cannot validate the origin certificate. A client that trusts the OS certificate store sees a normal HTTPS connection. A client that pins or uses mTLS must trust the per-run ephemeral certificate. It must not pin to the origin certificate.

The #1356 request is not available today:

- Clients that validate the origin certificate with their standard trust stores. Not available in the technical preview.
- A log-mode record of the would-be-denied hostnames. Not available. `log` mode records traffic without a would-block mark. `audit` mode marks with `wouldBlock=true`.
- Enforce-mode block and log of disallowed hosts. Available today.
- Documentation of direct IP connections, missing or encrypted server names, and URL-inspection rules. Not written down anywhere. A hostname rule needs a server name. An IP literal or an encrypted SNI has no documented behavior. URL-path rules are not in the current file format; the `allow` list holds hostnames only.

The #1356 validation plan is: run the unmodified Node feature and the component tests without distributing the runner CA bundle. Verify that a request to a disallowed host fails in enforce mode and appears in the firewall log.

## What this means here

These workflows use the firewall today. Each job below runs `ubuntu-24.04-firewall` in `enforce` mode with one host added on top of the defaults, `api.github.com`:

- `.github/workflows/coverage-gate.yml`, the `publish-badge` job.
- `.github/workflows/image-devcontainer-base.yml`, the `version` job.
- `.github/workflows/labeler.yml`, the `label` job.
- `.github/workflows/nightly.yml`, the `list-tests` job.
- `.github/workflows/pr-metrics.yml`, the `pr-metrics` job.
- `.github/workflows/release-please.yml`, the `update-prs` job.
- `.github/workflows/semantic-commits.yml`, the `semantic-pull-request` job.

The permission each job holds today is the following. It is the record of the setting at the time of this entry.

| Job                     | File                          | Permission block                                        |
| ----------------------- | ----------------------------- | ------------------------------------------------------- |
| `publish-badge`         | `coverage-gate.yml`           | job level `contents: write`                             |
| `version`               | `image-devcontainer-base.yml` | job level `contents: write`                             |
| `label`                 | `labeler.yml`                 | workflow level `contents: read`, `pull-requests: write` |
| `list-tests`            | `nightly.yml`                 | workflow level `contents: read`                         |
| `pr-metrics`            | `pr-metrics.yml`              | workflow level `contents: read`, `pull-requests: read`  |
| `update-prs`            | `release-please.yml`          | job level `contents: read`, `id-token: write`           |
| `semantic-pull-request` | `semantic-commits.yml`        | workflow level `contents: read`, `pull-requests: read`  |

`coverage-gate.yml` and `image-devcontainer-base.yml` hold no workflow-level block. Both jobs above read content and then write content, so they hold `contents: write` only. They do not hold a `contents: read` grant. Check this table against the workflow files when you change either block.

The `allow` list in `.github/egress-firewall.yaml` is therefore not the whole picture: `github.com`, `codeload.github.com`, and the two GitHub-managed starred defaults stay enabled, so each firewall job can also reach those. The `contents` permission comes from a workflow-level block, or from a job-level block that names the scope again.

The firewall is the mechanism behind #1285, which is closed. The formatting and lint jobs (#1310), the devcontainer build (#1311), and the component tests (#1312) closed on 2026-12-12. #1311 was blocked on this TLS behavior until then. Closing those issues did not change a runner: the `check-format` and `lint` jobs in `ci.yml` and the devcontainer build job in `image-devcontainer-base.yml` still run on `ubuntu-latest`. Do not move a job to the firewall runner without a complete allow list and the `contents: read` permission.

Do not re-add the installer wrapper. An earlier trial wrapped the upstream Node installer and replaced the system trust bundle. The inspected image metadata and layers held no runner CA. The wrapper and its retained-certificate check add per-build work.

Keep the CA bundle out of the repository. Do not commit a runner CA or a runner-specific trust store. The per-run certificate is destroyed when the run ends, so a stored copy is stale.

## Configure it today

1. Grant `contents` read access at the workflow level, or on each firewall job. A job that also writes content holds `contents: write`, and that value carries no read access.
2. Keep the policy file at `.github/egress-firewall.yaml`.
3. Start with `mode: log`. Read the outbound hosts in the run summary and the workflow run artifact. Build the `allow` list from that list.
4. Move to `mode: audit`. Read the `wouldBlock=true` entries. Adjust the `allow` list.
5. Move to `mode: enforce` with the final list.

## See also

- [GitHub early access program for the native egress firewall](https://github.com/github-early-access/actions-native-egress-firewall)
- marinatedconcrete/config#1285, the parent rollout issue, closed
- marinatedconcrete/config#1310, #1311, #1312, the rollout issues for the format and lint jobs, the devcontainer build, and the component tests, closed
- marinatedconcrete/config#1356, the TLS passthrough request, closed
