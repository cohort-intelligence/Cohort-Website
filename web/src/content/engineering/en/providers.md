---
title: Providers, harnesses, and no silent fallback
summary: How one desktop app runs models through four vendor runtimes, and why it refuses to guess when something is missing.
order: 2
source: docs/providers.md
diagram: A built-in account or a custom connection enters the runtime mapping, which picks a harness by protocol. Responses goes to Codex, Chat Completions to Copilot, Anthropic Messages to Claude Code, a Copilot token to Copilot, and a Gemini API key to Gemini. The mapping leads to a harness adapter and to a model catalogue read live from the same connection. RoutedAgentRuntime does no protocol conversion, alias mapping or failover.
---

cohort uses two words that are easy to mix up. A **Provider** is an account or a compatible API connection that supplies models. A **Harness** is the execution engine that runs an agent turn against it. Each agent selects one Provider connection and one model from that connection's catalogue. There is no separate runtime picker.

## Four harnesses, four integrations

The four harnesses are not wrappers around one HTTP client. Each is integrated the way its vendor ships it.

- **Codex** runs the CLI bundled with its SDK and talks to its app-server over JSON-RPC. The simpler `exec` API cannot bridge host tools and interactive approvals, and cohort needs both.
- **Claude Code** runs through the Claude Agent SDK.
- **Google Gemini** runs Google's Antigravity CLI over ACP. cohort's tools reach it through a loopback MCP bridge that exists for one turn and requires a random header credential.
- **GitHub Copilot** runs through the Copilot SDK.

The vendor-specific code sits behind one adapter per harness. Above the adapters, an agent turn looks the same whichever vendor runs it.

## The connection decides the harness

A built-in account maps to its own harness. A custom connection is defined by its protocol, and the protocol decides the rest:

- OpenAI Responses runs on Codex.
- OpenAI Chat Completions runs on Copilot.
- Anthropic Messages runs on Claude Code.
- A Copilot token runs on Copilot, and a Gemini API key on Gemini.

Local Ollama serves both OpenAI protocols, so it can sit behind either Codex or Copilot.

`RoutedAgentRuntime` then dispatches the turn. It does not convert between protocols, map model aliases, or fail over to another connection. Endpoint, protocol and authentication mode cannot be edited after a connection is saved. Changing one means creating a new connection.

## Why it refuses to guess

Many tools fall back quietly: if a model is unavailable, they use another. cohort treats that as a defect.

The product's main idea is cross-model review, where one model implements and a different one reviews. If the reviewer silently became the implementer's model, the review would still appear in the timeline and would mean much less. So there are three rules:

- A model is always chosen from the connection's live catalogue. There is no free-text model ID field.
- The model selector shows loading, error and retry states. It never substitutes a default.
- If a connection is missing, the turn fails with a message that names it.

Catalogue reads are kept separate from authentication. A failed catalogue request does not sign the account out, and cohort does not probe accounts at startup. You ask for a check, and the check sends no prompt and no repository content.

## Anthropic-compatible endpoints

Several model vendors now serve the Anthropic Messages protocol next to their own API. That lets Claude Code run against them with no new harness. A connection needs an endpoint and one credential.

Listing models is the awkward part. These services often publish their catalogue on a different path from the Messages endpoint. A connection can therefore declare an optional catalogue endpoint, with two constraints:

- It must share the origin of the main endpoint, because it receives the same credential.
- cohort reads only the declared endpoint. It does not probe likely paths or fall back between them.

Quick fill presets for DeepSeek, Zhipu GLM, MiniMax, Kimi and Alibaba Bailian do nothing more than prefill a new draft with those addresses.

## What "supported" means

A preset that fills in a URL is not support. To count as a supported Provider in Project mode, a connection and its harness must pass three checks end to end through the shared tool runtime, including approval and denial:

1. **Skills**: load and follow the instructions assigned to the agent.
2. **MCP**: discover and call tools from assigned MCP services.
3. **Project tools**: run the enabled workspace tools under cohort's permission rules.

Anything that has not been verified this way stays labelled preview. The Quick fill presets are previews today: they come from vendor documentation and unauthenticated probes, and have not all been run with live keys. The repository includes an opt-in smoke check, `npm run test:provider`, so that anyone with a key can run the standard against a service.
