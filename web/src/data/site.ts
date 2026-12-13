const organization = 'https://github.com/cohort-intelligence'

export const REPOSITORY_URL = `${organization}/cohort`
export const CLONE_URL = `${REPOSITORY_URL}.git`
export const WEBSITE_REPOSITORY_URL = `${organization}/cohort-intelligence.github.io`
export const LICENSE_URL = `${REPOSITORY_URL}/blob/main/LICENSE`

/** Link to a file in the cohort repository, for example `docs/providers.md`. */
export function repositoryFile(path: string): string {
  return `${REPOSITORY_URL}/blob/main/${path}`
}
