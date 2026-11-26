export interface Guide {
  slug: string;
  title: string;
  summary: string;
  sections: [heading: string, points: string[]][];
  official: [name: string, url: string][];
}

export const GUIDES: Guide[] = [
  {
    slug: 'copyright-claim-or-strike',
    title: 'Copyright claim or copyright strike?',
    summary: 'They are different things on YouTube, with different risks. Find out which one you have first.',
    sections: [
      ['A Content ID claim', ['Usually raised automatically when part of your video matches a rights holder’s file.', 'It can change who earns from the video or where it can be watched.', 'On its own it is not a strike against your channel.']],
      ['A copyright strike', ['Follows a legal request to remove your video.', 'It puts your channel at risk. Several active strikes can end the channel.']],
      ['What to do', ['Read the notice in YouTube Studio and note which part of the video is named.', 'Check your licence or permission for that exact material.', 'Dispute or counter-notify only if you honestly have the right. A counter-notice is a legal statement, so get legal advice first.']],
    ],
    official: [['YouTube Help', 'https://support.google.com/youtube']],
  },
  {
    slug: 'hacked-channel',
    title: 'Your channel has been hacked: first steps',
    summary: 'Act on the Google account first, because the channel hangs from it.',
    sections: [
      ['Right now', ['Use Google’s account recovery page.', 'From a clean device, change the password of your account and your email.', 'Turn on two-step verification and sign out unknown devices.']],
      ['After you are back in', ['Remove channel managers you do not recognise.', 'Check payment details, linked apps, video links and live streams.', 'Contact YouTube through its help centre and keep a record of what changed.']],
      ['Avoid a second scam', ['Do not pay strangers who offer to recover your account, and never send anyone a password or sign-in code.']],
    ],
    official: [['Google account recovery', 'https://accounts.google.com/signin/recovery'], ['YouTube Help', 'https://support.google.com/youtube']],
  },
  {
    slug: 'monetisation-limited',
    title: 'Monetisation limited or switched off',
    summary: 'The notice tells you which rule is in question. Start there.',
    sections: [
      ['Understand the decision', ['Read the message in YouTube Studio and the policy it names.', 'Check whether it affects one video or the whole channel.']],
      ['Before you appeal', ['Look across your channel for the same problem, including titles, thumbnails and descriptions.', 'Fix what breaks the rule.', 'Note the deadline shown in the notice.']],
      ['Your appeal', ['State plainly what your content is, how you made it and what you changed.', 'No one can promise a result. The platform decides.']],
    ],
    official: [['YouTube Help', 'https://support.google.com/youtube']],
  },
  {
    slug: 'disclosing-sponsorships',
    title: 'How to disclose a sponsorship',
    summary: 'Viewers should know you were paid before they act on what you say.',
    sections: [
      ['When', ['Payment, free products, travel, discounts or affiliate commission all count as a connection to mention.']],
      ['How', ['Say it in clear words, early, in the same language as the content.', 'Do not hide it among hashtags or below a “more” button.', 'Turn on the platform’s paid promotion setting as well.']],
      ['Check your country', ['Rules differ. In India see the ASCI guidelines; in the United States see the Federal Trade Commission’s guidance.']],
    ],
    official: [['ASCI (India)', 'https://www.ascionline.in'], ['Federal Trade Commission (US)', 'https://www.ftc.gov']],
  },
];
