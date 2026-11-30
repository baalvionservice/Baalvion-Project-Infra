// Facts about the network itself. Anything left empty is not shown anywhere on the site.
// Fill in only what can be proved to a platform that asks.

export interface Person {
  name: string;
  role: string;
  bio: string;
  profileUrl?: string;
}

export interface Figure {
  value: string;
  label: string;
}

export const TEAM: Person[] = [];

/** For example { value: '12', label: 'channels managed' }. */
export const FIGURES: Figure[] = [];

/** The month the figures were counted, such as 'November 2026'. */
export const FIGURES_AS_OF: string = '';

export const PHONE: string = '';
