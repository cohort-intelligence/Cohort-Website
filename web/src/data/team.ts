export interface TeamMember {
  /** GitHub login, linked to the profile. */
  github: string
  /** Display name. Without one the member is listed by GitHub login. */
  name?: string
}

// Listed by first commit to the Cohort repository. Roles and longer profiles
// are intentionally left out for now.
export const team: TeamMember[] = [{ github: 'Wixee' }, { github: 'zhaopeng10123-cyber' }]

/** GitHub profile URL for a team member. */
export function memberProfileUrl(member: TeamMember): string {
  return `https://github.com/${encodeURIComponent(member.github)}`
}
