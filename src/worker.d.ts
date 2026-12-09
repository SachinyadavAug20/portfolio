/* Type surface of src/worker.js — the Worker is plain JS on purpose (it ships
   as dist/_worker.js), so this declaration file is what lets TypeScript
   type-check its consumers and lets its helpers be unit-tested. Keep in sync
   with src/worker.js. */

export interface ContributionDay {
  date: string;
  count: number;
  level: number;
}

export interface GithubContributions {
  /** "N contributions in the last year" — the figure GitHub shows on the profile */
  total: number;
  days: ContributionDay[];
  streak: { current: number; longest: number; activeDays: number };
  breakdown: Record<string, number>;
  metrics: Record<string, number>;
  repos: string[];
  otherRepos: number;
  orgs: string[];
  from: string;
  to: string;
  fetchedAt: number;
}

/** Scrapes GitHub's profile contribution calendar HTML. Throws when the markup
 *  no longer matches, so the caller can fall back to a generated calendar. */
export function parseContributions(html: string): GithubContributions;
