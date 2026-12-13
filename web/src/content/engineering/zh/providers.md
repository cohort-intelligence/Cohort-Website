---
title: Provider、Harness，以及不做静默回退
summary: 一个桌面应用怎样通过四家厂商的运行时跑模型，以及为什么缺了东西的时候它宁可报错也不替你猜。
order: 2
source: docs/providers.md
diagram: 内置账号或自定义连接进入运行时映射，映射按协议选出 Harness。Responses 对应 Codex，Chat Completions 对应 Copilot，Anthropic Messages 对应 Claude Code，Copilot token 对应 Copilot，Gemini API key 对应 Gemini。映射之后是 Harness 适配器，以及从同一个连接实时读取的模型目录。RoutedAgentRuntime 不做协议转换、不做别名映射、不做故障转移。
---

cohort 里有两个容易混淆的词。**Provider** 是提供模型的账号或兼容 API 连接；**Harness** 是拿着它去执行一轮 Agent 对话的执行引擎。每个 Agent 选定一个 Provider 连接，再从这个连接的目录里选一个模型。除此之外没有单独的“运行时”选项。

## 四个 Harness，四种接法

这四个 Harness 不是同一个 HTTP 客户端外面套的四层壳。每一个都按厂商发布它的方式来接。

- **Codex** 运行 SDK 自带的 CLI，通过 JSON-RPC 和它的 app-server 通信。更简单的 `exec` 接口没法桥接宿主工具和交互式审批，而这两样 cohort 都需要。
- **Claude Code** 通过 Claude Agent SDK 运行。
- **Google Gemini** 通过 ACP 运行 Google 的 Antigravity CLI。cohort 的工具经由一座回环 MCP 桥提供给它，这座桥只存在一轮对话的时间，并且要求带上随机生成的请求头凭据。
- **GitHub Copilot** 通过 Copilot SDK 运行。

厂商相关的代码都收在各自的适配器后面。在适配器之上，不管由哪家来跑，一轮对话看起来都一样。

## 连接决定 Harness

内置账号对应它自己的 Harness。自定义连接由协议来定义，协议定了，其余也就定了：

- OpenAI Responses 走 Codex。
- OpenAI Chat Completions 走 Copilot。
- Anthropic Messages 走 Claude Code。
- Copilot token 走 Copilot，Gemini API key 走 Gemini。

本地 Ollama 两种 OpenAI 协议都支持，所以放在 Codex 或 Copilot 后面都可以。

接下来由 `RoutedAgentRuntime` 派发这一轮。它不做协议转换，不做模型别名映射，也不会故障转移到另一个连接。端点、协议和认证方式在连接保存之后就不能再改，要改就得新建一个连接。

## 为什么宁可报错也不猜

很多工具会悄悄回退：某个模型不可用，就换一个顶上。cohort 把这当作缺陷。

这个产品的核心想法是跨模型评审：一个模型实现，另一个不同的模型评审。如果评审者被悄悄换成了和实现者相同的模型，时间线上照样会出现一条评审，分量却差了很多。所以有三条规则：

- 模型只能从连接的实时目录里选，没有手填模型 ID 的输入框。
- 模型选择器会显示加载中、出错和重试，但绝不会自己填一个默认值。
- 连接不存在时，这一轮直接失败，并在错误信息里点名是哪个连接。

读取目录和认证是分开的。目录请求失败不会让账号登出，cohort 启动时也不会去探测账号。检查要由你主动发起，而且检查过程不发送任何提示词，也不发送仓库内容。

## 兼容 Anthropic 协议的端点

不少模型厂商现在除了自家 API，还提供兼容 Anthropic Messages 协议的端点。这样不需要新增 Harness，Claude Code 就能对着它们跑。一个连接只需要一个端点地址和一个凭据。

麻烦的是列出模型。这些服务的模型目录，路径常常和 Messages 端点不一样。所以连接可以另外声明一个可选的目录端点，但有两条限制：

- 它必须和主端点同源，因为它会收到同一个凭据。
- cohort 只读取声明的那个端点，不会去试探可能的路径，也不会在几个路径之间回退。

DeepSeek、智谱 GLM、MiniMax、Kimi 和阿里云百炼的快速填充预设，做的事情仅仅是把这些地址预先填进新建的草稿里。

## “支持”是什么意思

能帮你填好 URL 的预设不等于支持。要算作 Project 模式下受支持的 Provider，连接和它的 Harness 必须通过共享的工具运行时，端到端跑通三项检查，其中包含批准和拒绝两种情况：

1. **Skills**：加载并遵循分配给 Agent 的指令。
2. **MCP**：发现并调用所分配 MCP 服务里的工具。
3. **项目工具**：在 cohort 的权限规则之下运行已启用的工作区工具。

没有这样验证过的，一律标为预览。快速填充预设目前都是预览：它们来自厂商文档和不带凭据的探测，还没有全部用真实密钥跑过。仓库里带了一个需要手动开启的冒烟检查 `npm run test:provider`，手里有密钥的人都可以拿它对某家服务跑一遍这套标准。
