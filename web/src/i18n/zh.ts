import type { Dictionary } from './en'

export const zh: Dictionary = {
  meta: {
    title: 'Cohort：面向多 Agent 团队的桌面工作区',
    description:
      'Cohort 是一个开源、本地优先的桌面工作区。各司其职的 Agent 在你的机器上并肩实现、评审、验证每一处改动。',
    engineeringTitle: '工程设计',
  },
  nav: {
    label: '主导航',
    home: 'Cohort 首页',
    skip: '跳到正文',
    features: '功能',
    engineering: '工程设计',
    github: 'GitHub',
    switchLanguage: '切换到英文',
  },
  hero: {
    logo: 'Cohort',
    headline: '面向多 Agent 团队的桌面工作区。',
    lead: '开源，本地优先。官方账号和自定义环境变量连接可以混用，让各司其职的 Agent 在你的机器上并肩实现、评审、验证每一处改动。',
    primary: '从源码构建',
    secondary: '在 GitHub 上查看',
    facts: ['Apache-2.0', 'macOS 和 Windows', '不需要账号或中转服务器'],
    imageAlt:
      'Cohort 桌面工作区：左侧 Coordinator 把任务分派给 Implementer 和 Reviewer，右侧并排显示 Git 改动。',
  },
  why: {
    eyebrow: '为什么用 Cohort',
    title: '一支 Agent 团队，就在你自己的机器上。',
    items: [
      {
        title: '为多 Agent 协作而生',
        body: '在一个项目里协调分工明确的队友（Coordinator、Implementer、Reviewer、Researcher）：委派实现、跨模型独立评审、团队讨论，每次交接都可以点开查看。',
      },
      {
        title: '不被厂商锁定',
        body: '官方账号和多个相互隔离的环境变量连接可以并存。比如用 GitHub Copilot 实现，再用 Claude Code 评审。',
      },
      {
        title: '不往仓库里塞东西',
        body: '团队配置、讨论记录和经系统加密的密钥都留在本地应用数据目录，不会写进你的代码仓库。',
      },
      {
        title: '沿用已有配置',
        body: '通过只读预览，从本机的 Claude Code、Codex、Copilot CLI 和 VS Code 配置导入 Skills 和 MCP 服务，密钥不会被复制。',
      },
      {
        title: '原生支持 worktree 的工作台',
        body: '在标题栏切换分支或 Git worktree，不打断讨论和终端；改动可以并排查看、暂存和提交。',
      },
    ],
  },
  features: {
    eyebrow: '功能',
    title: '它能做什么。',
    items: [
      {
        title: 'Agent 团队与跨模型评审',
        body: '把目标交给 Coordinator，由它分派给各司其职的队友：用 GitHub Copilot 实现，用 Claude Code 评审。每次交接都能点开，每个 Agent 的模型可以随时切换。',
        link: '使用指南',
        alt: 'Coordinator 把任务分派给 GitHub Copilot 和 Claude Code，为每个 Agent 切换模型，并排查看 Git 改动。',
      },
      {
        title: '官方账号与多实例环境变量连接',
        body: '直接使用官方账号，或者并排启动多个相互隔离的环境变量连接。内置的快速填充预设和变量简写覆盖 Ollama、DeepSeek、智谱 GLM、MiniMax、Kimi 和阿里云百炼。',
        link: 'Provider 与 Harness',
        alt: '内置官方账号旁边是多个自定义环境变量连接和快速填充预设。',
      },
      {
        title: 'Skills、MCP 与明确的工具管控',
        body: '通过只读预览从现有工具导入本地 Skills 和 MCP 服务，按 Agent 分配；敏感操作需要审批，授权范围可以限定。',
        link: '插件、工具与权限',
        alt: '导入 Skills 和 MCP 服务，按 Agent 开关能力，并用限定范围的授权批准一条 Shell 命令。',
      },
    ],
  },
  ecosystem: {
    eyebrow: 'Harness 与 Provider',
    title: '用你已经有的账号。',
    lead: 'Provider 是提供模型的账号或兼容 API 连接，Harness 是它背后的执行引擎。每个 Agent 选定一个连接，再从该连接的实时目录里选一个模型。',
    harnesses: '执行引擎（Harness）',
    presets: '快速填充预设',
    ready: '模型选择器读取的是每个连接的实时目录。不需要手填模型 ID，也不会悄悄换用别的连接。',
    preview:
      '快速填充预设按各厂商文档预填连接信息。多数仍标为预览，要等 Skills、MCP 和项目工具用真实密钥端到端验证之后才会去掉。',
  },
  start: {
    eyebrow: '开始使用',
    title: '从源码运行。',
    lead: '目前还没有预编译的安装包。克隆仓库后启动开发版即可；打包成本地独立安装版的命令见 README。',
    requirementsTitle: '需要准备',
    requirements: [
      'Node.js 24.18 或更高版本（含 npm），以及 Git',
      '一个已登录的官方账号、一个自定义环境变量连接，或本地 Ollama',
      'macOS（Apple Silicon 或 Intel）或 Windows x64',
    ],
    codeLabel: '终端命令',
    readme: '阅读完整的快速开始',
  },
  engineering: {
    eyebrow: '工程设计',
    title: '它是怎么做出来的。',
    lead: '三篇短文，讲桌面端背后的几个设计决定。每篇文末都链接到仓库里的完整文档。',
    read: '阅读全文',
    all: '全部工程笔记',
    indexTitle: '工程笔记',
    indexLead:
      'Cohort 是一个 Electron 应用，在同一套权限模型之下运行四家厂商的 Agent 运行时。这几篇笔记讲的是其中最费心思的部分。',
    back: '工程设计',
    source: '仓库中的完整文档',
    diagram: '示意图',
    next: '下一篇',
    previous: '上一篇',
  },
  team: {
    eyebrow: '团队',
    title: '两个人做的。',
    lead: 'Cohort 由两个人设计和开发。',
  },
  footer: {
    license: '以 Apache-2.0 许可证开源',
    repository: 'GitHub 上的 Cohort',
    website: '本站源码',
    disclaimer:
      'Cohort 是独立项目，与 Anthropic、GitHub、Google、Microsoft、OpenAI 没有隶属关系，也未获得其背书。各厂商标识归其所有者所有。',
  },
}
