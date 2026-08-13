# About This Sandbox

This document explains what this Raspberry Pi environment is, why it's locked down the way it is, and how to use it safely as the human operator.

## What this is

This is a Raspberry Pi dedicated to running Claude Code (an AI coding agent) against real Git repositories. It is set up as a contained, single-purpose sandbox: the Pi's only job is to let an AI agent read code, run commands, and propose changes, inside a set of hard boundaries that limit what it can see, reach, and do.

## Why it exists

Delegating coding work to an AI agent is useful, but an agent that can run arbitrary shell commands is also a real risk if it misbehaves — whether from a bug, a bad instruction, or a prompt-injection attack embedded in something it reads (a file, a web page, an issue comment, etc.). Rather than trusting the agent's judgement alone, this sandbox is built so that even if the agent tries to do something harmful, the surrounding system prevents or contains it. The goal is to get the benefit of AI-assisted coding without betting the operator's other accounts, other machines, secrets, or production systems on the agent always behaving correctly.

## Threat model and the "default answer is no" philosophy

The working assumption is that the agent can be wrong, can be manipulated, and should never be the last line of defense. Every capability the agent has — filesystem access, network access, credentials, git permissions — is something that had to be explicitly granted, not something that was left open by default. If a capability isn't clearly needed for coding work, it stays off. When in doubt, the sandbox is configured to deny, not allow, so gaps in foresight fail closed rather than open.

## The restricted, non-sudo `aiagent` account

Claude Code runs as a dedicated OS user, `<aiagent-user>`, that is separate from the operator's normal login account. This account:

- Has no authorized sudo access — it is not in any sudoers configuration granting elevated privileges.
- Is used for nothing except running the coding agent.

This means that even a fully compromised or misbehaving agent session is confined to whatever `<aiagent-user>` itself is allowed to touch on the system.

## Filesystem separation from the operator account

The operator's normal account (referred to here as `<operator-user>`) and `<aiagent-user>` have separate home directories and separate permissions. `<aiagent-user>` cannot read or write `<operator-user>`'s home directory, personal files, SSH keys, or other credentials. Project repositories that the agent works on live under `<aiagent-user>`'s own space, kept apart from the operator's personal files.

## Root-owned Claude Code managed policy

Claude Code's permission and tooling policy is enforced through a managed settings file owned by `root`. Because `<aiagent-user>` cannot write to it, the agent cannot loosen its own permissions, re-enable disabled tools, or edit its way out of the sandbox — changing the policy requires root access that the agent doesn't have. This managed policy also blocks spawning subagents and background agents, so the agent cannot use those mechanisms to run work outside the reviewed, foreground session.

## Mandatory Bubblewrap sandboxing

Every Bash command Claude Code runs — and any child processes that command spawns — executes inside a [Bubblewrap](https://github.com/containers/bubblewrap) (`bwrap`) sandbox, not just as a plain shell command. This enforces working-directory and managed filesystem restrictions on those commands: what they can read and where they're allowed to write is constrained by the sandbox configuration, not left to the command itself. Bubblewrap governs shell commands and their children specifically — it is not a blanket wrapper around every internal Claude Code tool (e.g. its own file-read/file-edit tools operate under the harness's own permission checks, not inside a `bwrap` invocation).

## Network restrictions

The host firewall restricts outbound network access from `<aiagent-user>` to what's needed for coding work. Blocked:

- Private/local IPv4 ranges (e.g. home LAN and other RFC1918 address space)
- Tailscale address space
- Docker network ranges
- Link-local and multicast IPv4 ranges
- The equivalent IPv6 local and multicast ranges
- Outbound TCP port 22 (SSH)

This means the agent cannot pivot to other devices on the local network or Tailscale, cannot reach Docker services on the host, and cannot open outbound SSH sessions elsewhere.

HTTPS traffic to the public internet works (e.g. for package registries, the GitHub API, documentation). This is not a claim that HTTPS is the only permitted public-internet traffic or that every other public port is blocked — the restrictions above are what's explicitly blocked; general public-internet reachability outside those ranges is not otherwise restricted by this policy.

## Fine-grained GitHub PAT, scoped tightly

Git operations authenticate using a fine-grained GitHub personal access token that is:

- Restricted to a specific, pre-selected list of repositories (not all repos, not org-wide).
- Limited to the **Contents** and **Pull Requests** permissions, both set to read/write.
- Granted no other permissions (no admin, no Actions, no secrets access, etc.).

Git credentials are not stored on the sandbox. The token is entered only when Git itself prompts for credentials during an operation (e.g. `push`); it is not saved in a credential helper, config file, or environment variable.

## Protected main branch and PR-only workflow

Branch protection is configured per repository, not globally — each repo that should be protected has to be set up individually. This repository's `main` branch is currently protected with:

- PR-only merging (no direct pushes to `main`)
- Deletion protection
- Force-push blocking
- Required conversation resolution before merge

This ensures every change the agent proposes gets a human checkpoint before it becomes part of the mainline history.

## Small, reviewable tasks with explicit approval checkpoints

Work is scoped into small, reviewable units rather than large, open-ended tasks. The operator reviews and approves before anything hard-to-reverse happens — pushing a branch, opening a PR, merging. Keeping tasks small keeps each diff easy to actually read, which is what makes the review step meaningful rather than a rubber stamp.

## Connecting from Windows into the Pi

From a Windows machine, connect to the Pi over SSH using **your own operator account**, not `<aiagent-user>`. Replace `<operator-user>` and `<pi-hostname-or-ip>` with your actual username and the Pi's address on your network.

```powershell
ssh <operator-user>@<pi-hostname-or-ip>
```

Use PowerShell, Windows Terminal, or an SSH client such as PuTTY.

## Day-to-day workflow

Once connected to the Pi as `<operator-user>`:

1. **Switch to the aiagent account:**

   ```bash
   sudo -iu <aiagent-user>
   ```

2. **Enter the target repository:**

   ```bash
   cd ~/projects/<repo-name>
   ```

3. **Verify you're on the intended feature branch, not `main`:**

   ```bash
   git status
   git branch --show-current
   ```

4. **Start Claude Code:**

   ```bash
   claude
   ```

5. **Give the agent its task**, and let it work.

6. **Review the changes it proposes** before accepting anything — read the diff, don't just trust the summary:

   ```bash
   git diff
   git status
   ```

7. **Commit** once the diff looks right:

   ```bash
   git add <files>
   git commit -m "<message>"
   ```

8. **Push the feature branch** (never `main`):

   ```bash
   git push -u origin <feature-branch>
   ```

9. **Open a pull request through the GitHub web interface.** GitHub CLI authentication has not been configured on this sandbox, so `gh pr create` is not available — use github.com to open the PR.

10. **Review the PR** like any other PR — diff, description, checks.

11. **Merge** once satisfied.

## Important warnings

> - **Never** paste secrets, passwords, tokens, or credentials into a conversation with Claude. Anything typed into the session should be treated as potentially logged or retained.
> - **Never** add `<aiagent-user>` to sudoers or otherwise grant it elevated privileges.
> - **Never** store SSH keys (or other long-lived credentials) in the `<aiagent-user>` environment or its repositories.
> - **Never** weaken the firewall rules or the root-owned Claude Code managed policy to "make something work" — if a task seems to require that, stop and reconsider the task instead.
> - **Never** work directly on `main`. Always use a feature branch and a pull request.

## Troubleshooting: safe verification commands

These are read-only checks you can run to confirm the sandbox is configured as expected. None of them modify anything.

**Confirm you're running as the restricted agent account, not root or your own user:**

```bash
whoami
id
```

**Confirm the aiagent account has no sudo access:**

```bash
sudo -l
```

Expect this to fail or show no permitted commands — if it lists commands you can run, that's a red flag.

**Confirm you're not on `main`:**

```bash
git branch --show-current
```

**Confirm the expected remote is configured:**

```bash
git remote -v
```

**Confirm network restrictions are in effect** (run from inside the sandbox — these should fail):

```bash
ping -c 1 <a-known-home-lan-ip>
ssh -o ConnectTimeout=5 <any-host>
```

The `ping` should fail because private/local ranges are blocked; the `ssh` should fail because outbound port 22 is blocked.

**Confirm HTTPS internet access still works** (this should succeed):

```bash
curl -sI https://github.com
```

**Confirm the managed policy file is root-owned and not writable by the agent:**

```bash
ls -l /etc/claude-code/managed-settings.json
```

Expect the owner to be `root` and the file to not be writable by `<aiagent-user>`.

If any of these checks come back showing looser permissions than described here, stop and flag it to the operator rather than continuing to work.
