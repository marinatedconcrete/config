# Agent Instructions

## Documentation and Code Comments

- Use [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/) for all documentation and code comments.
- Apply the writing rules and the approved dictionary meanings in ASD-STE100, Issue 9.
- Use approved words. Use technical nouns and technical verbs only as the standard permits.
- Use the same term for the same item in all parts of a document.
- Use American English spelling.
- Use short sentences and the active voice. Give one instruction in each sentence.
- Use a maximum of 20 words in procedural sentences and 25 words in descriptive sentences.
- Use the imperative form for instructions. Use complete sentences for explanations.
- Do not use slang, idioms, or contractions.
- Apply these rules to Markdown files, new release notes, and comments in code, configuration files, and examples.
- Keep past changelog entries unchanged, including their wording and Markdown format. Use the standard for all new entries.
- Keep commands, identifiers, URLs, version numbers, and tool directives unchanged when you change prose.
- Keep the existing Markdown syntax style when you change prose. Preserve heading markers, list markers, and code-block formatting.
- Keep license text and third-party source text unchanged. For generated text, change the source or template when possible.
- Check the wording against the standard. A formatting check does not show ASD-STE100 compliance.

## Development Environment

- This repository uses a devcontainer. See `.devcontainer/` for its configuration. Use the devcontainer CLI to run commands in the devcontainer when possible. If the CLI is not available, run commands on the host. Report missing tools, such as `just`.
- The devcontainer runs `.devcontainer/post-create-command.sh` when it creates the container. The script installs the package manager, the dependencies, and the Ansible collection. Run `pnpm install --frozen-lockfile` again after a change to `pnpm-lock.yaml`.
- Use the `build_files` pattern for container images. See `devcontainer-base` and `kairos-fedora` for examples. Keep stages, arguments, mounts, labels, and final image settings in the Containerfile. Put package installation and setup commands in executable scripts under `images/<name>/build_files/`.

## Formatting and Lint Checks

- Before you make a commit, run `just format`. This command formats YAML, JSON, Markdown, and the justfile. See the justfile recipes for the formatting rules.
- Run `just check-format` to check the format.
- Run `just lint` to run the actionlint, Ansible, hadolint, Kustomize, path policy, Pod Security level, Renovate, and ShellCheck checks. The Ansible and Pod Security checks start Minikube, so `just lint` needs Docker.

## Tests

- Run `just test` to run the Kustomize component playbooks and the release shell tests in `.github/scripts/`. Its only Node test is the `redis` manifest check in the `paperless` playbook. Run `just kustomization-test <component>` to run the Node tests in one test directory and its playbook. The `redis` directory has no playbook, so the recipe fails at the playbook step after its Node test passes. Run `npm test --prefix .github/release` for the release suite in `.github/release/`. Run `just coverage-gate` for the Node suites and the shell tests that `.coverage-thresholds.json` lists. The gate does not run the component Node tests, and its shell test list omits `download-integrity.test.sh`.

### Risk-based testing

Apply this policy to contributors, reviewers, and agents, including Hive scanner and quality agents.
Before you file a test issue or propose a test-only pull request, answer these questions in the description.

1. What could fail, and who or what would it affect?
2. Which existing checks would miss the failure, and why?
3. What is the simplest reliable way to detect it? Consider maintenance, CI time, and false alarms.

Use coverage reports to find behavior to examine.
Do not file an issue or request a test only because a line, branch, or file lacks coverage.
If existing checks cover the risk, skip the new test. Cite the existing checks in any open discussion.

- **Add** a test for behavior that matters. For example, a Service can select the wrong Pod even when the Deployment is ready. Write and read a key through the Redis Service to check the connection.
- **Simplify** a test when a smaller check detects the same failure. For example, use an existing YAML parser to check a required input. Avoid a custom parser for one assertion.
- **Skip** a new assertion about key order or spacing unless a consumer depends on it. Use the existing formatter for style checks.

Use a unit test for an isolated rule. Use an integration test when the risk concerns the interaction between components.
For a test of a test tool, identify a false pass or false failure it prevents.
For example, a coverage check can pass when its file pattern selects no source files.
Before you remove or combine tests, explain which protection remains and which protection you lose.

### Coverage exceptions

Keep required checks in force. Do not disable a check or lower a threshold only to get a passing result.
For a proposed exception in [the coverage settings](.coverage-thresholds.json), document the uncovered behavior, its impact, and any other protection.
Explain the cost of a direct test and when to review the exception again.

- For a threshold change, show the results before and after the change. Limit the change to the affected suite and metric. Apply the same review to a 100% threshold.
- Use the component allowlist only when both the standalone playbook and the CI matrix entry are absent. Record the reason for the exception. Remove the entry when you add the playbook and matrix entry together.

## Commit Messages

- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages. Use types such as `feat`, `fix`, `docs`, `chore`, and `test`. Add `!` for a breaking change. For example, use `feat!: rename ...`.
- Keep the summary short. Put more information in the message body if necessary. Put issue or pull request references in parentheses after the summary if necessary.
- Use signed commits when possible. See commit `Support GPG Signing of Commits (#76)`.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for pull request titles.
