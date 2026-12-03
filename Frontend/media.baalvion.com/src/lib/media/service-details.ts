// What each service includes. A service is open only while it has an entry here.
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
    gets: ['Asset-level ownership documentation', 'Review of ownership evidence by our team', 'Tracked cases for unauthorised uploads, copyright claims and release requests'],
    needs: ['A link to each work', 'Honest evidence of ownership or licence', 'Quick answers when a platform sets a deadline'],
    limits: ['We do not claim content without a real right to it', 'We do not offer Content ID, which only YouTube can grant', 'Court action and legal advice need a lawyer'],
  },
  'channel-review': {
    gets: ['A review of titles, thumbnails, audience retention and publishing frequency', 'A prioritised written action plan'],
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
  'promotion-campaigns': {
    gets: ['A campaign plan with objective, audience, budget and dates', 'Setup through the platform’s own advertising tools', 'A report of spend and the platform’s reported results'],
    needs: ['An agreed budget, paid for advertising separately from our fee', 'Access granted through the advertising platform’s permissions'],
    limits: ['Paid promotion does not guarantee subscribers or income', 'We never buy views, followers or engagement'],
  },
  'thumbnail-design': {
    gets: ['Thumbnail concepts for each video', 'Channel banner, profile image and a consistent visual style', 'Agreed revision rounds and source files'],
    needs: ['Your video or a summary of it', 'Brand assets and images you have the right to use'],
    limits: ['Thumbnails must reflect the content and follow platform policy', 'Click-through results vary'],
  },
  'video-editing': {
    gets: ['Long-form and short-form editing', 'Titles, captions and basic sound clean-up', 'Agreed revision rounds and delivery dates'],
    needs: ['Raw footage and a brief', 'Licences for any music or third-party clips'],
    limits: ['We do not add material you have no right to use', 'Turnaround depends on length and footage quality'],
  },
  'subtitles': {
    gets: ['Timed subtitle files in the languages agreed', 'Translated titles and descriptions', 'A review pass for names and terms'],
    needs: ['The final video and any glossary', 'The languages you want to reach'],
    limits: ['Dialects and wordplay may be adapted rather than translated literally', 'New languages do not guarantee new viewers'],
  },
  'dubbing': {
    gets: ['Voice tracks in the agreed languages', 'Script adaptation and timing', 'A review copy before publishing'],
    needs: ['The final video and a clean audio mix where possible', 'Written consent from anyone whose voice is replaced or recreated'],
    limits: ['Synthetic voices are used only with consent and disclosed where platforms require it', 'Availability of multi-language audio depends on the platform'],
  },
  'metadata-translation': {
    gets: ['Translated titles, descriptions and tags', 'Search phrasing checked in the target language'],
    needs: ['The videos to localise', 'The languages and regions you want'],
    limits: ['Translation helps discovery but does not guarantee it'],
  },
  'music-distribution': {
    gets: ['Release preparation and metadata', 'Delivery to streaming services through distribution partners', 'A file of rights and split agreements for each release'],
    needs: ['Master recordings and artwork', 'Proof of ownership or licence for composition and recording', 'Written agreement from every contributor on splits'],
    limits: ['Each store decides what it accepts and when it goes live', 'Samples without clearance cannot be released'],
  },
  'live-streaming': {
    gets: ['A continuous stream built from your own videos', 'Scheduling, playlist order and monitoring', 'Notes on interruptions and what caused them'],
    needs: ['Videos you own, including their music', 'A channel that has live streaming enabled'],
    limits: ['Platforms may limit monetisation of repetitive streams', 'A stream can be interrupted by the platform or the connection'],
  },
  'video-distribution': {
    gets: ['A publishing plan for further platforms', 'Versions formatted for each destination', 'A record of what was published where'],
    needs: ['Rights that cover each platform and territory', 'Access through each platform’s permissions'],
    limits: ['Each platform applies its own rules and revenue terms', 'Content with limited music or footage rights is excluded'],
  },
  'memberships-setup': {
    gets: ['Tier and perk design', 'Setup guidance and a posting calendar', 'Member communication templates'],
    needs: ['A channel eligible for the platform’s membership features', 'Perks you can keep delivering'],
    limits: ['Eligibility is decided by the platform', 'Promised perks are your commitment to your members'],
  },
  'idea-generator': {
    gets: ['AI-assisted topic research for your niche', 'A shortlist reviewed by our team, with the reasoning'],
    needs: ['Your goals, audience and recent videos'],
    limits: ['AI suggestions can be wrong, so facts are checked before use', 'You decide what to make'],
  },
  'title-thumbnail-helper': {
    gets: ['Several title directions and thumbnail concepts per video', 'AI-assisted drafts refined by our team'],
    needs: ['The video or a summary of it'],
    limits: ['Options must describe the video honestly', 'No click-through figure is promised'],
  },
  'comment-analysis': {
    gets: ['Comments grouped into questions, requests and complaints', 'A short written summary with video ideas'],
    needs: ['Your permission to process the comments on the chosen videos'],
    limits: ['AI-assisted grouping can misread tone, so check before acting', 'Comments are used only for your report'],
  },
  'creator-referrals': {
    gets: ['A personal referral code', 'A view of who joined with it'],
    needs: ['An active creator account'],
    limits: ['Any reward is set out in written terms before it applies', 'Referred creators are reviewed like everyone else'],
  },
  'affiliate-programme': {
    gets: ['Help choosing partners that suit your audience', 'Written terms and tracked links', 'Disclosure wording you can use'],
    needs: ['A creator account and the platforms you will share on'],
    limits: ['Every paid link must be disclosed', 'Earnings depend on your audience and the partner’s terms'],
  },
};
