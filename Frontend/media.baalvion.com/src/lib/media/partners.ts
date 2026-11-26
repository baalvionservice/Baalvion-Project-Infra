export interface Partnership {
  platform: string;
  title: string;
  /** Public page where the platform itself confirms the partnership. */
  proofUrl: string;
}

// Add an entry only after the platform has approved us in writing. Nothing is shown while this is empty.
export const PARTNERSHIPS: Partnership[] = [];
