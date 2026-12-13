// English is the source of truth for interface copy. `Dictionary` is derived
// from it, so zh.ts fails type checking when a key is missing or misnamed.

export const en = {
  meta: {
    title: 'cohort: one desktop workspace for multi-agent teams',
    description:
      'cohort is an open-source, local-first desktop workspace where focused agents implement, review, and verify changes side by side on your machine.',
    engineeringTitle: 'Engineering',
  },
  nav: {
    label: 'Primary',
    home: 'cohort home',
    skip: 'Skip to content',
    features: 'Features',
    engineering: 'Engineering',
    github: 'GitHub',
    switchLanguage: 'Switch to Chinese',
  },
  hero: {
    logo: 'cohort',
    headline: 'One desktop workspace for multi-agent teams.',
    lead: 'Open source and local-first. Mix official accounts and custom env-var connections so focused agents implement, review, and verify changes side by side on your machine.',
    primary: 'Build from source',
    secondary: 'View on GitHub',
    facts: ['Apache-2.0', 'macOS and Windows', 'No account or relay server'],
    imageAlt:
      'cohort desktop workspace: a Coordinator delegates to an Implementer and a Reviewer on the left, with Git diffs side by side on the right.',
  },
  why: {
    eyebrow: 'Why cohort',
    title: 'A team of agents, on your own machine.',
    items: [
      {
        title: 'Built for multi-agent collaboration',
        body: 'Coordinate specialized teammates (Coordinator, Implementer, Reviewer, Researcher) in one project: delegated implementation, independent cross-model review, and team discussions with clickable handoffs.',
      },
      {
        title: 'No vendor lock-in',
        body: 'Mix official accounts and multiple isolated env-var connections side by side. Implement with GitHub Copilot and review with Claude Code, for example.',
      },
      {
        title: 'Zero repo clutter',
        body: 'Team configs, discussion histories, and OS-encrypted secrets stay in local app data. Nothing is written into your repositories.',
      },
      {
        title: 'Reuse your existing setup',
        body: 'Import Skills and MCP servers from local Claude Code, Codex, Copilot CLI, and VS Code configs through a read-only preview, without copying secrets.',
      },
      {
        title: 'Worktree-native Workbench',
        body: 'Switch branches or Git worktrees from the header without interrupting discussions or terminals, and inspect, stage, and commit diffs side by side.',
      },
    ],
  },
  features: {
    eyebrow: 'Features',
    title: 'What it does.',
    items: [
      {
        title: 'Agent Teams & Cross-Model Review',
        body: 'Give Coordinator a goal to delegate across focused teammates, implementing with GitHub Copilot and reviewing with Claude Code, with clickable handoffs and live per-agent model switching.',
        link: 'User guide',
        alt: 'Coordinator delegates to GitHub Copilot and Claude Code, switches models per agent, and reviews Git diffs side by side.',
      },
      {
        title: 'Official Accounts & Multi-Instance Env Providers',
        body: 'Use official accounts or launch multiple isolated environment-variable connections side by side. Built-in Quick fill presets and env shorthands cover Ollama, DeepSeek, Zhipu GLM, MiniMax, Kimi, and Alibaba Bailian.',
        link: 'Providers and harnesses',
        alt: 'Built-in official accounts next to several custom environment-variable connections and Quick fill presets.',
      },
      {
        title: 'Skills, MCP, and Explicit Tool Control',
        body: 'Import local Skills and MCP servers from existing tools with read-only previews, assign them per agent, and approve sensitive actions with scoped grants.',
        link: 'Plugins, tools and permissions',
        alt: 'Importing Skills and MCP servers, toggling capabilities per agent, and approving a Shell command with a scoped grant.',
      },
    ],
  },
  ecosystem: {
    eyebrow: 'Harnesses & Providers',
    title: 'Bring the accounts you already have.',
    lead: 'A Provider is an account or compatible API connection that supplies models. A Harness is the execution engine behind it. Every agent picks one connection and one model from its live catalogue.',
    harnesses: 'Harnesses',
    presets: 'Quick-fill presets',
    ready:
      'Model pickers load each connection’s live catalogue. No manual model IDs, no silent fallbacks.',
    preview:
      'Quick-fill presets prefill a connection from vendor documentation. Most are still marked preview until Skills, MCP, and project tools are verified end to end with live keys.',
  },
  start: {
    eyebrow: 'Get started',
    title: 'Run it from source.',
    lead: 'There are no prebuilt installers yet. Clone the repository and start the development build. Commands for packaging a standalone local install are in the README.',
    requirementsTitle: 'You need',
    requirements: [
      'Node.js 24.18 or newer with npm, and Git',
      'One signed-in official account, a custom env connection, or local Ollama',
      'macOS (Apple Silicon or Intel) or Windows x64',
    ],
    codeLabel: 'Terminal commands',
    readme: 'Read the full quick start',
  },
  engineering: {
    eyebrow: 'Engineering',
    title: 'How it is built.',
    lead: 'Three short notes on the decisions behind the desktop app, each with a link to the full document in the repository.',
    read: 'Read the note',
    all: 'All engineering notes',
    indexTitle: 'Engineering notes',
    indexLead:
      'cohort is an Electron app that runs four vendor agent runtimes behind one permission model. These notes explain the parts that took the most care.',
    back: 'Engineering',
    source: 'Full document in the repository',
    diagram: 'Diagram',
    next: 'Next',
    previous: 'Previous',
  },
  team: {
    eyebrow: 'Team',
    title: 'Built by two people.',
    lead: 'cohort is designed and built by a team of two.',
  },
  footer: {
    license: 'Apache-2.0 licensed',
    repository: 'cohort on GitHub',
    website: 'Website source',
    disclaimer:
      'cohort is an independent project and is not affiliated with or endorsed by Anthropic, GitHub, Google, Microsoft, or OpenAI. Vendor marks belong to their owners.',
  },
}

type Widen<Value> = Value extends string
  ? string
  : Value extends readonly (infer Item)[]
    ? Widen<Item>[]
    : { [Key in keyof Value]: Widen<Value[Key]> }

export type Dictionary = Widen<typeof en>
