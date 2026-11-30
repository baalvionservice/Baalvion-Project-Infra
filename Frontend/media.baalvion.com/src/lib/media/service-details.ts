// What each open service includes. Add an entry here before marking a service available.
export interface ServiceDetail {
  gets: string[];
  needs: string[];
  limits: string[];
}

export const SERVICE_DETAILS: Record<string, ServiceDetail> = {
  'channel-management': {
    gets: ['An assigned manager', 'A publishing plan and production schedule you can see', 'Help with titles, thumbnails, descriptions and playlists', 'A support desk for problems on the channel', 'Statements for earnings recorded with us'],
    needs: ['Proof that the channel is yours', 'An accepted written agreement', 'Access granted through the platform’s own permissions where a task needs it'],
    limits: ['The channel stays in your account', 'We do not post anything you have not agreed to', 'No promise of views, subscribers or income'],
  },
  'rights-management': {
    gets: ['A record of your works and why you own them', 'Review of those records by our team', 'Cases for copied videos, claims and release requests, followed to a result'],
    needs: ['A link to each work', 'Honest evidence of ownership or licence', 'Quick answers when a platform sets a deadline'],
    limits: ['We do not claim content without a real right to it', 'We do not offer Content ID, which only YouTube can grant', 'Court action and legal advice need a lawyer'],
  },
  'channel-review': {
    gets: ['A person reads through your titles, thumbnails, retention and upload rhythm', 'A written list of actions in order of priority'],
    needs: ['Your channel link', 'The figures from your analytics that you are happy to share'],
    limits: ['A review is advice, not a promise of growth'],
  },
  'content-strategy': {
    gets: ['Suggested formats and series', 'A publishing calendar you can keep to', 'A review of what worked after an agreed period'],
    needs: ['Your goals and how much time you have', 'Examples of videos you are proud of'],
    limits: ['You decide what to make', 'No promise of views or subscribers'],
  },
  sponsorships: {
    gets: ['Invitations to briefs reviewed by our team', 'Deliverables, approvals and status in one place'],
    needs: ['A completed profile and your consent to be listed', 'Clear disclosure on paid content'],
    limits: ['We cannot promise that invitations will arrive', 'You can decline any brief'],
  },
  'influencer-campaigns': {
    gets: ['Review of your brief', 'Search and shortlist of creators who agreed to be listed', 'Deliverable review and a downloadable campaign report'],
    needs: ['A verified company account', 'Goals, deliverables, dates, budget and usage rights'],
    limits: ['Creators may decline', 'No promise of views or sales'],
  },
  'account-security': {
    gets: ['A walk through sign-in, recovery settings, channel permissions and linked apps', 'A written list of what to change'],
    needs: ['You at your own computer; you make the changes'],
    limits: ['We never ask for your password or codes', 'No account can be made impossible to attack'],
  },
  'strike-help': {
    gets: ['A plain explanation of the notice you received', 'The options and deadlines it gives you', 'Help preparing your response'],
    needs: ['The notice itself', 'Your licence or permission for the material named'],
    limits: ['Only the platform decides the result', 'A legal counter-notice may need a lawyer'],
  },
  'content-rights': {
    gets: ['An ownership record for each work', 'A place for the proof, ready for a claim or a copy'],
    needs: ['Links, licences, contracts or project files'],
    limits: ['A record helps prove a right; it does not create one'],
  },
  'earnings-reports': {
    gets: ['Gross, commission and net for each entry', 'Paid or unpaid status', 'A spreadsheet download'],
    needs: ['A creator account'],
    limits: ['Covers earnings recorded with Baalvion Media, not everything you earn elsewhere', 'Not a tax statement'],
  },
  troubleshooting: {
    gets: ['Help working out why traffic or a feature changed', 'The next step to try, or the right platform support route'],
    needs: ['What changed, when, and any message shown'],
    limits: ['Some causes only the platform can see'],
  },
  'hacked-channel-help': {
    gets: ['Guidance through the platform’s official recovery process', 'A checklist for securing the account afterwards'],
    needs: ['Proof that the channel is yours'],
    limits: ['We cannot restore an account ourselves', 'Never pay anyone who asks for your password to recover it'],
  },
  'monetisation-appeals': {
    gets: ['The policy named in the notice, explained', 'A review of the videos concerned', 'Help writing an accurate appeal'],
    needs: ['The notice and its deadline'],
    limits: ['Only the platform can restore monetisation'],
  },
};
