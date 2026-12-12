import { getCollection, type CollectionEntry } from 'astro:content'
import type { Locale } from '../i18n'

export interface Note {
  /** Locale-neutral identifier, also the last URL segment: `providers`. */
  slug: string
  /** Locale-neutral route: `/engineering/providers/`. */
  route: string
  entry: CollectionEntry<'engineering'>
}

/** Engineering notes for one locale, in reading order. Entry ids are `<locale>/<slug>`. */
export async function notes(locale: Locale): Promise<Note[]> {
  const entries = await getCollection('engineering', ({ id }) => id.startsWith(`${locale}/`))
  return entries
    .sort((first, second) => first.data.order - second.data.order)
    .map((entry) => {
      const slug = entry.id.slice(locale.length + 1)
      return { slug, route: `/engineering/${slug}/`, entry }
    })
}
