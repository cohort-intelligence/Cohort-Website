---
title: Keeping API keys out of everything
summary: Where cohort stores provider credentials, what reaches a child process, and what the design does not protect against.
order: 3
source: docs/credential-security.md
diagram: Saving a credential goes from a write-only settings form to a version 1 envelope carrying id, name and binding, then to safeStorage backed by DPAPI or Keychain, and ends as ciphertext on disk with no plaintext fallback. Running a turn decrypts and verifies id, name and binding, builds a child environment from an allowlist plus the one connection, starts the harness process without putting secrets in argv or config files, and redacts output, logs and errors.
---

A custom connection is, in practice, an API key in an environment variable. cohort also starts command-line tools, runs shells, launches MCP servers, and writes conversation history to disk. Each of those is a place a key could end up. The design goal is short: a key is readable in one process, for one turn, and nowhere else.

## Encrypted by the operating system, or not saved

Secrets are stored through Electron's `safeStorage`. On Windows the encryption key is wrapped with DPAPI and scoped to your user account. On macOS it derives from a secret in your Login Keychain.

There is no plaintext fallback. If OS encryption is unavailable, or the platform reports the unencrypted `basic_text` backend, saving fails with an error that says why.

## A value is bound to its connection

cohort does not encrypt the bare value. It encrypts a small JSON envelope:

```json
{ "v": 1, "id": "<profileId>", "name": "<VAR_NAME>", "binding": "<sha256>", "value": "<secret>" }
```

`binding` is a hash of the connection's ID and its definition, including the endpoint. On decryption all three fields must match.

The reason is specific. `safeStorage` on macOS uses AES-CBC without authentication, so the ciphertext alone cannot prove where it belongs. With the context inside the encrypted payload, three attacks on the file fail: moving a ciphertext to another connection, renaming the variable, and pointing the connection at a different endpoint so that the key is sent there.

## A child process gets almost nothing

When a turn starts, the harness child process does not inherit cohort's environment. Its environment is built from an empty map:

1. A short allowlist of system variables such as `PATH`, `HOME` and `TEMP`.
2. The values of the one selected connection.

Tokens, proxy settings and other credentials in the host process are not passed on.

Variable names are checked too. A connection cannot set variables that change how a process loads code or trusts servers: `NODE_*`, `LD_*`, `DYLD_*`, proxy variables, and TLS or certificate overrides are all rejected. Otherwise a "connection" could be used to inject a library or redirect traffic.

Two transport rules complete this. A non-loopback endpoint that receives a credential must use HTTPS, and catalogue requests refuse redirects, so a token is never forwarded to another host.

## No second copy

A secret has one home. It is never written to `argv`, generated configuration files, Team YAML, workspace snapshots, exports, or the page's `localStorage`.

The settings form is write-only. Only variable names cross back to the page, and leaving a field blank keeps the saved value.

Shell commands and MCP servers that an agent uses through cohort run in a separate tool runtime, and that runtime never receives Provider variables.

## Redaction that does not corrupt output

Model output and error messages pass through redaction before they reach the timeline or logs. The rules are tuned so that ordinary text survives:

- Any saved value of 8 characters or more is redacted.
- A value of 4 to 7 characters is redacted only if its variable name looks like a credential.
- Shorter values are never registered.

Without the last rule, a setting such as `CLAUDE_CODE_MAX_RETRIES=3` would turn every `3` in the output into a placeholder. The compaction-window setting is capped at seven digits for the same reason: it always stays under the eight-character threshold.

## What it does not protect against

The boundary is your operating-system user account.

The design protects against a copied disk, backup or cloud-synced folder, against keys leaking into Git, logs or exports, against other user accounts on the machine, and against one connection's key reaching another connection's process.

It does not protect against malicious code already running as you. That code can ask DPAPI or the unlocked Keychain for the same secrets, attach a debugger, or read a child's environment. No desktop app can prevent that, and cohort's documentation states the limit instead of implying more.
