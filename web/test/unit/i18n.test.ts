import { describe, expect, it } from 'vitest'
import { LOCALES, dictionary, localePath, otherLocale } from '../../src/i18n'
import { en } from '../../src/i18n/en'
import { zh } from '../../src/i18n/zh'

/** Every path to a string, with array positions, so list lengths must match too. */
function keys(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix]
  if (Array.isArray(value)) return value.flatMap((item, index) => keys(item, `${prefix}[${index}]`))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, item]) =>
      keys(item, prefix ? `${prefix}.${key}` : key),
    )
  throw new Error(`Unexpected value at ${prefix}`)
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
  return []
}

describe('interface copy', () => {
  it('has the same keys and list lengths in English and Chinese', () => {
    expect(keys(zh)).toEqual(keys(en))
  })

  it('leaves no string empty in either language', () => {
    for (const locale of LOCALES)
      expect(strings(dictionary(locale)).filter((text) => text.trim() === '')).toEqual([])
  })

  it('translates the prose rather than repeating the English', () => {
    const [english, chinese] = [strings(en), strings(zh)]
    const sentences = english.flatMap((text, index) => (text.length > 40 ? [index] : []))
    expect(sentences.length).toBeGreaterThan(10)
    for (const index of sentences) expect(chinese[index]).not.toBe(english[index])
  })
})

describe('localePath', () => {
  it('keeps English at the root and puts Chinese under /zh/', () => {
    expect(localePath('en', '/', '/')).toBe('/')
    expect(localePath('zh', '/', '/')).toBe('/zh/')
    expect(localePath('en', '/engineering/providers/', '/')).toBe('/engineering/providers/')
    expect(localePath('zh', '/engineering/providers/', '/')).toBe('/zh/engineering/providers/')
  })

  it('prefixes the deployment sub-path, with or without a trailing slash', () => {
    expect(localePath('en', '/', '/Cohort-Website')).toBe('/Cohort-Website/')
    expect(localePath('zh', '/engineering/', '/Cohort-Website/')).toBe(
      '/Cohort-Website/zh/engineering/',
    )
  })

  it('always ends the path with a slash and keeps the fragment', () => {
    expect(localePath('en', 'engineering', '/')).toBe('/engineering/')
    expect(localePath('zh', '/#features', '/base/')).toBe('/base/zh/#features')
  })

  it('switches between the two locales', () => {
    expect(otherLocale('en')).toBe('zh')
    expect(otherLocale('zh')).toBe('en')
  })
})
