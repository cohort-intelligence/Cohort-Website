---
title: Three processes, one contract
summary: How cohort divides Electron's main, preload and renderer code, and why every message between them is checked on both sides.
order: 1
source: docs/architecture.md
diagram: The renderer calls the preload bridge, which invokes the main process; results and events travel back. All three import one shared set of schemas. In the main process a runtime factory selects one of four harness adapters, and every tool call they make goes through ToolAgentRuntime.
---

cohort starts agent runtimes from four vendors, reads and writes your repositories, opens terminals, and stores API keys. Its interface is a web page. The architecture exists to keep those two facts apart: the page should be able to ask for things, and nothing more.

## Four directories with one rule

The source tree has four parts, and each owns one kind of work.

- `main` owns the Electron lifecycle, application state, persistence and execution.
- `preload` exposes a typed desktop bridge to the page.
- `renderer` holds React views, forms and local interface state.
- `shared` holds schemas, contracts and product models that depend on no SDK.

The rule is that `main`, `preload` and `renderer` may import `shared`, and never each other's implementation. The renderer cannot reach into the main process by accident, because there is nothing for it to import.

The renderer also runs with `sandbox: true`, `contextIsolation: true` and `nodeIntegration: false`. It has no Node.js APIs. Its only route out is the bridge.

## One registry, validated on both sides

Every operation the page can request is declared once, in a registry in `shared`. An entry names the channel and gives a zod schema for the arguments and another for the result.

Both ends read the same registry:

1. The preload script parses the arguments before it calls `ipcRenderer.invoke`.
2. The main process parses them again before the handler runs, and checks that the message came from the current window.
3. The preload script parses the result before handing it to the page.

Events pushed from main to the page are declared and parsed the same way.

Checking twice looks redundant. It is deliberate: the main process does not trust the page, and the page gets a validated value instead of `unknown`. The TypeScript types on both sides are derived from the registry entry, so they cannot drift from what is actually checked.

## One owner for state

`WorkspaceController` is the single facade for application state, persistence and orchestration. It delegates to collaborators with narrow jobs: execution, delegation between agents, attachments, project and worktree selection, model catalogues, Workbench queries, Team settings. Each collaborator receives only the dependencies it needs and has no reference back to the controller.

The page never mutates state. It sends a validated command and later receives a snapshot.

Streaming makes this expensive if done naively, because a model emits its answer as many small deltas. Text and reasoning deltas are therefore published in 50 ms windows, while approvals and failures are published immediately. On the other side, the renderer reconciles each snapshot against the previous one and reuses equal objects, so a message row that did not change does not render again.

## Vendor SDKs stay behind adapters

Code that imports a vendor SDK lives in one directory of adapters: Codex, Claude Code, Gemini and Copilot. Only the runtime factory chooses between them. The rest of the main process works with SDK-independent request, result, event, tool and permission types.

The adapters do not get to act on their own. Every managed tool call and every MCP call goes through one runtime, `ToolAgentRuntime`, which applies the same permission rules and approvals whichever vendor is running. For Codex and Gemini the native CLI is started in an empty per-invocation workspace, and real repository operations stay in that shared runtime.

This is what makes cross-model review workable. An Implementer on one vendor and a Reviewer on another are held to identical rules, because the rules are not implemented in either vendor's code.

## What this does not give you

It is not an operating-system sandbox. Once you approve a Shell command, it runs with your user's privileges, and so does an MCP server you have assigned. The permission runtime decides what an agent may ask for and what needs your approval. It does not contain a process after you say yes. The project's security documentation says so plainly, and so should this page.
