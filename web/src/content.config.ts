import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

// One Markdown file per note and locale: src/content/engineering/<locale>/<slug>.md
const engineering = defineCollection({
  loader: glob({ pattern: '*/*.md', base: './src/content/engineering' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    order: z.number().int(),
    /** Path of the document in the Cohort repository that the note draws on. */
    source: z.string(),
    /** Text alternative for the note's diagram. */
    diagram: z.string(),
  }),
})

export const collections = { engineering }
