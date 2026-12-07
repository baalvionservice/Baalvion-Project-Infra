// Which paths need a session. Used by the edge middleware and the client guard.
// Every signed-in screen lives under one of these sections (src/app/(app)). If you add a new
// section there, add it here. Anything else is public or does not exist, and must be allowed
// through so a missing page answers 404 instead of redirecting to the login page.
const PRIVATE_SECTIONS = ['admin', 'candidate', 'company', 'dashboard'];

// `(public)/candidate/[id]` and `(public)/company/[id]` are public profile pages that share a prefix
// with the private workspaces, so only a single non-reserved segment (the profile id) is open.
const RESERVED_PRIVATE_SEGMENTS: Record<'candidate' | 'company', readonly string[]> = {
  candidate: ['dashboard', 'profile', 'rankings', 'submissions', 'tasks', 'live-session'],
  company: [
    'analytics', 'billing', 'compare', 'dashboard', 'feedback', 'invoices',
    'live-session', 'onboarding', 'recordings', 'settings', 'submissions',
    'subscription', 'tasks', 'usage',
  ],
};

function isPublicEntityProfile(pathname: string): boolean {
  const match = pathname.match(/^\/(candidate|company)\/([^/]+)\/?$/i);
  if (!match) return false; // deeper paths (e.g. /candidate/submissions/[id]) stay private
  const kind = match[1].toLowerCase() as 'candidate' | 'company';
  return !RESERVED_PRIVATE_SEGMENTS[kind].includes(match[2].toLowerCase());
}

export function isPrivatePath(pathname: string): boolean {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname); // so an encoded spelling cannot slip past
  } catch {
    return true; // unreadable address: treat as private
  }
  const section = path.split('/').filter(Boolean)[0]?.toLowerCase() ?? '';
  return PRIVATE_SECTIONS.includes(section) && !isPublicEntityProfile(path);
}
