import { COMPANY } from './company';

export interface LegalPage {
  slug: string;
  title: string;
  sections: [heading: string, paragraphs: string[]][];
}

const operator = `Baalvion Media is operated by ${COMPANY.name} (CIN ${COMPANY.cin}), ${COMPANY.address}.`;
const reach = `Write to ${COMPANY.email} or use the contact page.`;
const analytics = Boolean(process.env.NEXT_PUBLIC_GA_ID);

export const LEGAL_PAGES: LegalPage[] = [
  {
    slug: 'privacy',
    title: 'Privacy policy',
    sections: [
      ['Who we are', [operator]],
      ['What we collect', [
        'Forms: your name, email address, message, and, for membership applications, your channel link and follower number if you give it.',
        'Accounts: the details you enter when you sign up and sign in.',
        'Verification documents and insight screenshots you upload. They are stored encrypted and each staff opening is recorded.',
        'Creator media kit: the profiles, follower and performance figures, audience description, prices and past brand work you enter, and your phone number if you give it. If you agree to be listed, verified brands on Baalvion Media see the media kit, but never your phone number, email address or screenshots.',
        'If you verify a YouTube channel with Google, we keep the channel ID and keep no access to your Google account.',
        'Technical data: your IP address is used to limit abuse, and server logs record requests.',
      ]],
      ['Why we use it', ['To answer you, review applications, run your account and keep the service secure. We ask for your consent on each public form.']],
      ['Connected platform accounts', [
        'When you add a YouTube channel, we may show you and our staff its public subscriber, view and video counts, read through YouTube API Services. We hold these figures for a few hours only and do not store them.',
        'Private channel statistics are not connected. Verifying a YouTube channel reads its ID and name once, with read-only permission; the access token is then discarded.',
        'Any connection uses the platform’s official sign-in. If we later ask to read more, this policy will first list each permission, what we read, why, and how long we keep it.',
        'Baalvion Media uses YouTube API Services. By using that feature you also agree to the YouTube Terms of Service at https://www.youtube.com/t/terms. Google’s privacy policy is at http://www.google.com/policies/privacy.',
        'You can remove our access at any time on Google’s security settings page, https://security.google.com/settings/security/permissions, as well as by asking us to delete your data.',
        'Deleting data held by us does not affect any data stored by YouTube.',
        'Our use of information received from Google APIs follows the Google API Services User Data Policy, including its Limited Use requirements.',
      ]],
      ...(analytics
        ? [['Analytics', ['If you allow it, Google Analytics counts visits to our public pages and receives technical data about your browser. It is not loaded on sign-in or account pages, or if you do not allow it.']] as [string, string[]]]
        : []),
      ['Who else receives it', [
        'Providers that host the service and send email act on our behalf.',
        'We do not sell your personal data.',
      ]],
      ['How long we keep it', ['We have not yet fixed set periods. We keep records while your request or account is active and while the law requires it. You can ask us to delete your data.']],
      ['Your choices', ['Signed-in users can download their data and ask for deletion on the privacy page of their account. We act on deletion requests within 7 days, and tell you what the law requires us to keep.', 'You can also ask to correct your data or withdraw consent, or send privacy questions and complaints. ' + reach]],
      ['Children', ['Our forms are for adults. A parent or guardian must write to us for anyone under 18.']],
    ],
  },
  {
    slug: 'terms',
    title: 'Terms of use',
    sections: [
      ['Who you are dealing with', [operator]],
      ['Services', ['Sending an enquiry or an application creates no contract and costs nothing.', 'Paid work starts only after scope, fees and rights are agreed in writing.']],
      ['Platform terms', ['Baalvion Media uses YouTube API Services. By using features that connect to YouTube, you agree to be bound by the YouTube Terms of Service at https://www.youtube.com/t/terms. Other platforms’ terms apply to their features.']],
      ['No promised results', ['We do not guarantee views, subscribers, sales, income or the outcome of any platform appeal.']],
      ['Your responsibilities', ['Give accurate information, use only content you have the right to use, and follow the rules of each platform you publish on.']],
      ['Your content', ['You keep ownership of your content. Any licence we or a brand need is set out in the written agreement for that work.']],
      ['Acceptable use', ['No fake engagement, impersonation, unlawful content, or attempts to break or overload the service.']],
      ['Questions and disputes', ['Write to us through the contact page first so we can try to resolve it. Further terms on liability, governing law and disputes are still being prepared.']],
    ],
  },
  {
    slug: 'cookies',
    title: 'Cookie policy',
    sections: [
      ['What we use', [
        'A sign-in cookie (baalvion_refresh) keeps you logged in. It cannot be read by page scripts.',
        'A setup cookie (baalvion_onboarded) remembers whether you finished account setup, for seven days.',
      ]],
      ['Advertising and tracking', analytics
        ? ['We set no advertising cookies. Google Analytics cookies are set only if you choose “Allow”. Your choice is remembered in your browser; clear this site’s data to be asked again.']
        : ['These public pages set no advertising or analytics cookies. This policy will change before any are added.']],
      ['Control', ['You can delete or block cookies in your browser. Signing in will not work without the sign-in cookie.']],
    ],
  },
  {
    slug: 'copyright',
    title: 'Copyright complaints',
    sections: [
      ['If your work appears here without permission', [reach]],
      ['Include', ['Your name and contact details, the work you own, the page address where it appears, a statement that you own the rights or act for the owner, and that your notice is accurate.']],
      ['Content on other platforms', ['We cannot remove videos from YouTube or any other platform. Use that platform’s own copyright tool.']],
      ['What happens next', ['We review the notice and may remove the material while we check it.']],
    ],
  },
  {
    slug: 'creator-guidelines',
    title: 'Creator guidelines',
    sections: [
      ['Be real', ['No bought followers, views or comments, and no false claims about your audience.']],
      ['Disclose paid work', ['Say clearly when content is sponsored, gifted or contains affiliate links, and use the platform’s paid promotion setting.']],
      ['Respect rights', ['Use music, footage and images only with permission or a valid licence.']],
      ['Protect people', ['No harassment or hate. Take extra care with children and with anyone’s private information.']],
      ['Keep accounts safe', ['Turn on two-step verification and never share your password, including with us.']],
    ],
  },
  {
    slug: 'platforms',
    title: 'Platform independence',
    sections: [
      ['Not affiliated', ['Baalvion Media is independent. It is not owned, certified, endorsed or approved by YouTube, Google, TikTok, Meta, Microsoft or any other platform. Their names belong to their owners.']],
      ['What we cannot do', ['We cannot restore an account, remove a strike, reverse a platform decision or grant monetisation. Only the platform can.']],
    ],
  },
];
