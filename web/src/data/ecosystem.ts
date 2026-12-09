import bailian from '../assets/logos/bailian.svg?url'
import claudeCode from '../assets/logos/claude-code.png?url'
import codex from '../assets/logos/codex.png?url'
import deepseek from '../assets/logos/deepseek.svg?url'
import gemini from '../assets/logos/gemini.png?url'
import githubCopilot from '../assets/logos/github-copilot.svg?url'
import kimi from '../assets/logos/kimi.svg?url'
import minimax from '../assets/logos/minimax.svg?url'
import ollama from '../assets/logos/ollama.svg?url'
import zhipu from '../assets/logos/zhipu.svg?url'
import type { Locale } from '../i18n'

export interface Vendor {
  name: Record<Locale, string>
  logo: string
  /**
   * How the mark is made monochrome. `silhouette` paints its shape in the text
   * colour; `greyscale` keeps the artwork and removes its hue, for marks whose
   * shape would be lost as a flat silhouette.
   */
  treatment: 'silhouette' | 'greyscale'
}

function vendor(name: string, logo: string, treatment: Vendor['treatment'], zh = name): Vendor {
  return { name: { en: name, zh }, logo, treatment }
}

export const harnesses: Vendor[] = [
  vendor('Codex', codex, 'greyscale'),
  vendor('Claude Code', claudeCode, 'greyscale'),
  vendor('Google Gemini', gemini, 'silhouette'),
  vendor('GitHub Copilot', githubCopilot, 'greyscale'),
]

export const presets: Vendor[] = [
  vendor('Ollama', ollama, 'greyscale'),
  vendor('DeepSeek', deepseek, 'silhouette'),
  vendor('Zhipu GLM', zhipu, 'silhouette', '智谱 GLM'),
  vendor('MiniMax', minimax, 'silhouette'),
  vendor('Kimi (Moonshot)', kimi, 'silhouette'),
  vendor('Alibaba Bailian', bailian, 'greyscale', '阿里云百炼'),
]
