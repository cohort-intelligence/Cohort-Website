import { en, type Dictionary } from './en'
import { zh } from './zh'

export type { Dictionary }

export const LOCALES = ['en', 'zh'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

const dictionaries: Record<Locale, Dictionary> = { en, zh }

/** BCP 47 tags for `<html lang>` and `hreflang`. */
export const LANGUAGE_TAG: Record<Locale, string> = { en: 'en', zh: 'zh-Hans' }

/** Name of each language in that language, as shown in the switcher. */
export const LANGUAGE_NAME: Record<Locale, string> = { en: 'EN', zh: '中文' }

export function dictionary(locale: Locale): Dictionary {
  return dictionaries[locale]
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'en' ? 'zh' : 'en'
}

/**
 * Site path for a locale-neutral route such as `/` or `/engineering/providers/`.
 * English has no prefix, Chinese lives under `/zh/`, and `base` is the
 * deployment sub-path (`import.meta.env.BASE_URL`).
 */
export function localePath(locale: Locale, route: string, base: string): string {
  const root = base.endsWith('/') ? base : `${base}/`
  const prefix = locale === DEFAULT_LOCALE ? '' : `${locale}/`
  const [path = '', hash] = route.split('#')
  const trimmed = path.replace(/^\/+/, '')
  const withSlash = trimmed === '' || trimmed.endsWith('/') ? trimmed : `${trimmed}/`
  return `${root}${prefix}${withSlash}${hash === undefined ? '' : `#${hash}`}`
}
