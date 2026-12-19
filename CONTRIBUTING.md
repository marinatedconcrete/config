# Contributing

Thank you for your help with this repository.
This repository holds several parts, and each part has its own version and release.
See the [README](README.md) for the list of parts.

## Set up

You need a Docker engine (Docker Engine or Docker Desktop) and one client: the VS Code Dev Containers extension, or the dev container CLI. The devcontainer runs Docker-in-Docker with `privileged: true`, so a Docker engine is mandatory.

For the VS Code path, install the Dev Containers extension (`ms-vscode-remote.remote-containers`).
Run `Dev Containers: Reopen in Container` from the command palette.
The extension talks to Docker through the local Docker engine.

Install Node.js 22.12.0 or newer and npm on the host. The CLI requires Node.js 22.12.0 or newer (`npm view @devcontainers/cli engines` gives `node: >=22.12.0`).
Install the CLI with `npm install -g @devcontainers/cli`.
Run `devcontainer up --workspace-folder .` from the repository root.
Run a recipe with `devcontainer exec --workspace-folder . just check-format`.

The host does not need pnpm, `just`, Minikube, kcov, or `ansible-lint`. The container supplies them. Run `just lint` or `just test` only after the container starts, because the container supplies the tools.

- Use the devcontainer in `.devcontainer/`. It runs `.devcontainer/post-create-command.sh` when it creates the container. That script installs the package manager, the dependencies, and the Ansible collection.
- Run `pnpm install --frozen-lockfile` again after a change to `pnpm-lock.yaml`. The script runs only when the container is created.
- Run `just` to list the recipes.

## Make a change

- Read [AGENTS.md](AGENTS.md). It has the writing rules, the commit message rules, and the commands to run before a commit.
- Run `just format` before a commit. Run `just lint` and `just test` to check a change.
- For a test-only pull request, answer the [risk-based testing questions](AGENTS.md#risk-based-testing) in the summary.
- Use the [pull request template](.github/pull_request_template.md). The pull request title must follow [Conventional Commits](https://www.conventionalcommits.org/).
- Use `style:` for a commit or pull request that only changes formatting. Release Please skips releases that contain only these commits.
- Read the QA page in [docs/qa/](docs/qa) for the part that you change. It lists the checks that the part needs.
- When the pull request is ready for review, check the Reviewers list. If the list is empty, ask a code owner to review the change. The repository has two code owners.

## Report a problem or ask for a feature

Before you file a test issue, apply the [risk-based testing policy](AGENTS.md#risk-based-testing).
Open an issue with the [issue templates](.github/ISSUE_TEMPLATE).

## Add a Kustomize component

Use the prompt in [.github/prompts/add-kustomize-component.prompt.md](.github/prompts/add-kustomize-component.prompt.md). It is for people and for coding agents.
