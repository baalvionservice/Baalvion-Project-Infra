// Wording approved by the owner for launch on 2026-12-14. A lawyer and a CA have not reviewed it.
import { CIN, LEGAL_ENTITY_NAME, REGISTERED_ADDRESS as R } from '@baalvion/company';
import { SITE } from '@/lib/site';

const REGISTERED = `${R.street}, ${R.locality}, ${R.region} ${R.postalCode}, India`;
export const POLICIES: Record<string, { title: string; summary: string; contents?: boolean; sections: [string, string[]][] }> = {
  'creator-terms': { title: 'Creator terms', summary: 'The terms for creators who join campaigns.', sections: [
    ['Joining', ['You must be 18 or older and own or be authorised to manage each account you add.', 'Registration does not make you eligible for every campaign. We may accept or decline an application.']],
    ['Your content', ['Follow the campaign brief, the allowed edits and the platform rules.', 'Label every campaign post as advertising with the disclosure the campaign names.', 'Keep the post public until the campaign is settled.']],
    ['Direct offers', ['Brands can find you only if you turn on “Let brands find me”. They see your handle, country, language, categories, verified accounts and verified views. They never see your email or phone. You can turn it off at any time.', 'Before you accept an offer you see the brand fee, our fee on top, and what you earn.', 'Start only after we tell you the brand has paid. Post with the tag the offer names, such as #Ad, from the account we verified.', 'After the brand approves your post, or 5 days pass without an answer from the brand, we prepare your payout. Payout needs your identity and payout details verified, and tax is deducted where the law requires it. A second member of our staff approves every payout.']],
    ['Suspension', ['We may suspend an account for false information, bought or automated views, or breach of these terms. You may appeal from your dashboard or the contact page.']],
  ] },
  'brand-terms': { title: 'Brand terms', summary: 'The terms for brands and agencies that run campaigns.', sections: [
    ['Your brief', ['You confirm you have the rights to the assets you supply and that claims about your product are true and lawful.', 'By sending a video you allow us to edit it into versions and have creators post them as paid promotion for your campaign.']],
    ['Price and payment', ['We send a price showing the creator reward pool, service fee and operations cost. The campaign starts after you approve it and the agreed payment is received.', 'The price we show is the full amount you pay: no tax is added on top. Where we issue a tax invoice or credit note, you can read and print it in your portal.']],
    ['Monthly credit plans', ['A monthly plan charges the plan price every month and adds its credits after each successful payment.', 'You can cancel in your portal at any time. It then stops at the end of the month already paid.']],
    ['Direct offers', ['A direct offer is a fixed-fee job you send to one creator. The creator fee is the amount you set. Control The Market adds a platform fee on top, currently 15% of the creator fee. Before you send an offer you see the creator fee, our fee and the total you pay. The creator sees the same three numbers.', 'A creator may accept, decline, or ask for a different fee once. An offer that gets no answer closes after 7 days.', 'You pay Control The Market after the creator accepts, by bank transfer or card. The creator starts only after we receive your payment.', 'The creator sends you a link to the post. You approve it or ask for a change. If you do not answer within 5 days, the post counts as approved and the creator is paid.']],
    ['Your team', ['The account owner may invite others to work on campaigns and videos, and is responsible for what they do. Only the owner can approve prices, pay, read invoices and manage the team.']],
    ['Results', ['We report views we can verify. We do not guarantee views, sales or unique reach.']],
  ] },
  'reward-policy': { title: 'Reward policy', summary: 'How creator rewards are calculated, verified, capped and paid.', sections: [
    ['Calculation', ['Reward = verified eligible views × the campaign rate. The standard rate is ₹10,000 per 1,000,000 views, counted proportionally and rounded down to the paisa.', 'The rate is applied per approved post, and your balance adds up across campaigns.']],
    ['Eligible views', ['Only approved posts published inside the campaign dates count. A video can be claimed once.', 'Report views no later than 48 hours after the campaign ends.', 'Bought, automated, incentivised or otherwise invalid views are excluded.']],
    ['Automatic posting', ['If you allow it for a campaign, approved videos of that campaign may be posted to your connected accounts for you. You can turn it off at any time; posts already published stay until you remove them.']],
    ['Videos from the queue', ['A video given to you is held for 72 hours and you may hold 3 at a time. After that it can go to another creator.']],
    ['Unusual views', ['We check for unusual patterns, such as a sudden jump with very few likes or comments. The reward on a flagged post is not paid out until a person has looked at it.']],
    ['Cap', ['Rewards never exceed the campaign reward pool that has been funded. When it is used up, the campaign stops adding rewards.']],
    ['Payment', ['A balance becomes payable after the campaign is completed and its dispute window (7 days unless the campaign states otherwise) has passed.', 'A payout needs at least ₹1,000, verified identity and payout details, and any tax deduction the law requires. Smaller balances carry over.']],
    ['Corrections', ['A view count corrected by a platform can raise or lower an unpaid reward. Every change is recorded.']],
  ] },
  'content-policy': { title: 'Content and disclosure policy', summary: 'What may be published and how advertising must be labelled.', sections: [
    ['Disclosure', ['Every campaign post must be clearly labelled #Ad, #Sponsored or with the platform paid-partnership tool.']],
    ['Not allowed', ['Illegal products, adult content, hate, harassment, impersonation, false or unproven health or financial claims, unlicensed music or footage, and content aimed at children for restricted products.']],
    ['Takedown', ['Report a post through the contact page. We may remove it from a campaign and hold related rewards while we check.']],
  ] },
  terms: { title: 'Terms and conditions', summary: 'The general terms for using Control The Market. The terms for brands and creators add to these.', sections: [
    ['Who we are', [`Control The Market is run by ${LEGAL_ENTITY_NAME} (CIN ${CIN}, GSTIN 21AANCB3490M1ZF), registered office ${REGISTERED}. Write to us at support@baalvion.com or through the contact page.`]],
    ['What we do', ['We help brands promote videos through creators, and we let a brand send a fixed-fee offer to one creator. We report views we can verify. We do not guarantee views, sales or reach.']],
    ['Accounts', ['You must be 18 or older. Give true information and keep your sign-in safe. You are responsible for what happens under your account. We may suspend an account for false information, bought or automated views, or breach of these terms.']],
    ['Brands and creators', ['Brands also accept the brand terms. Creators also accept the creator terms, the reward policy and the content and disclosure policy. If they differ from these general terms, the more specific terms apply.']],
    ['Prices and payment', ['Prices are shown in rupees on the pricing page or in the quote we send you. A campaign price is shown before you pay. Direct offers show the creator fee, our fee on top and the total before you send them. Payment is by card or bank transfer.']],
    ['Refunds and cancellation', ['Read the refund and cancellation policy. Approved refunds reach the original payment account within 5 to 7 working days.']],
    ['Your content', ['You keep the rights to what you supply. You allow us to edit it into versions and have creators post it for the campaign you asked for. You confirm you have the rights to it.']],
    ['Privacy', ['How we use personal data is in the privacy policy.']],
    ['Changes and law', ['We may change these terms and will show the new version here. The laws of India apply.']],
  ] },
  'disputes-and-refunds': { title: 'Refund and cancellation policy', summary: 'How to cancel, when a brand is refunded, how long a refund takes, and how to challenge a decision.', sections: [
    ['How to ask', ['Write to support@baalvion.com or use the contact page. Give the campaign, plan or offer name.']],
    ['How long a refund takes', ['Once a refund is approved it reaches the original payment account within 5 to 7 working days. Your bank may need extra days to show it. For card payments, the card network sets that last step.']],
    ['Monthly plans', ['You can cancel a monthly plan in your portal at any time. It stops at the end of the month already paid. A month already paid is not refunded, and credits already added stay in your account.']],
    ['Creators', ['Raise a dispute from your content tab. Rewards on a disputed post are not paid until it is answered. We aim to answer within 7 days.']],
    ['Brands', ['Before a campaign goes live you may cancel and receive back money paid, less payment charges. After it goes live, money already earned by creators and work already done is not refunded; the unused creator pool is.']],
    ['Direct offers', ['If we cancel an offer after the brand has paid, the money is returned to the brand. A second member of our staff approves every refund.']],
    ['Refund method', ['Approved refunds are returned to the original payment account.']],
  ] },
  privacy: { title: 'Privacy policy', summary: 'What we collect, why we collect it, who sees it, how long we keep it, and how you delete it.', contents: true, sections: [
    ['In short', [
      '- We collect only what is needed to run campaigns, check views and pay people.',
      '- We never ask for, or see, your YouTube, Instagram, Facebook or TikTok password.',
      '- Nothing is posted on your account unless you post it, or you allow it for that campaign.',
      '- We do not sell personal data, show advertising with it, or use your videos or account data to train AI models.',
      '- Brands never see your email, phone, tax number or bank details.',
      '- You can ask us to show, correct or delete your data at any time.',
    ]],
    ['Who we are', [
      `Control The Market is run by ${LEGAL_ENTITY_NAME} (CIN ${CIN}), registered office ${REGISTERED}. We decide why and how your personal data is used on this site, and we are responsible for it.`,
      `For any question or complaint about your data, write to ${SITE.email} with the subject "Privacy".`,
    ]],
    ['If you are a creator', [
      '- Your account: name, email address and password. The password is stored only in scrambled form that we cannot read.',
      '- Your profile: display name, handle, email, phone number (optional), country, language, topics, and when you accepted the creator terms.',
      '- Your social accounts: the links you add, or the account name and an encrypted access key if you connect an account.',
      '- Your work: campaigns you apply to, videos given to you, links to your posts, view, like and comment counts, links you send as proof, and disputes.',
      '- Payouts: your legal name, PAN (where tax law needs it) and UPI ID or bank account. These are encrypted. The screen shows only a shortened form.',
      '- Money records: rewards earned, tax deducted and payments made.',
    ]],
    ['If you are a brand or agency', [
      '- Your account: name, email address and password, stored in scrambled form.',
      '- Your company: brand name, legal name, website, GSTIN (if you give it), contact email and phone.',
      '- Your team: the email addresses you invite and who joined.',
      '- Your campaigns: briefs, budgets, dates, the videos you upload and the versions made from them.',
      '- Money records: orders, payments, credits, subscriptions, invoices and refunds. Card and bank details are typed on the payment provider’s page. We never receive or store your card number.',
    ]],
    ['If you only visit or write to us', [
      'You can read this site without an account. If you use the contact form we keep your name, email, company (if given) and message.',
      'When anyone signs in, our sign-in service records the time, IP address and browser, to keep accounts safe.',
    ]],
    ['Why we use it', [
      '- To run your account and your campaigns, which is what you sign up for.',
      '- To check that accounts and views are real, and to stop fraud.',
      '- To pay creators and bill brands, and to keep the tax and accounting records the law requires.',
      '- To send you messages about your own campaigns, videos, payments and payouts, and team invitations you ask us to send.',
      '- To answer you, and to meet legal duties.',
      'We ask for your consent when you accept the terms, connect an account or allow automatic posting. You can withdraw it at any time. Some records must still be kept by law.',
    ]],
    ['Connected accounts: what we can and cannot do', [
      'Connecting is your choice. You sign in on the platform’s own page and it asks you what to allow. We then hold an access key, encrypted.',
      '- YouTube: see your channel name, upload videos, and read view, like and comment counts.',
      '- Facebook: see the Pages you manage, post videos to the Page you choose, and read their view counts. Personal profiles are not used.',
      '- Instagram: see your professional account and the Page linked to it, publish videos, and read their view, like and comment counts.',
      '- TikTok: see your account name, publish videos you choose to publish, and read their counts. Our staff never post on TikTok for you.',
      'We do not read your private messages or contacts, we do not change your profile, and we do not delete your posts.',
    ]],
    ['YouTube and Google data', [
      'We use YouTube API Services. By connecting YouTube you also agree to the YouTube Terms of Service (https://www.youtube.com/t/terms). Google’s Privacy Policy is at https://policies.google.com/privacy.',
      'Our use and transfer of information received from Google APIs follows the Google API Services User Data Policy (https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. We use it only to post campaign videos and report their results to you and the campaign, never for advertising.',
      'You can remove our access at any time in your creator portal, or at https://security.google.com/settings/security/permissions.',
    ]],
    ['People who appear in videos', [
      'Whoever uploads a video must have the right to use it, and the agreement of the people in it. We store the video, make edited versions and give them to creators to post as paid promotion.',
      `If you appear in a video and did not agree, write to ${SITE.email} and we will stop using it while we check.`,
    ]],
    ['AI', [
      'If a brand or our staff ask for suggested opening lines or captions, the campaign title, goal, brief, language and claims that are not allowed are sent to an AI provider (Anthropic) to write them. Creator details and videos are not sent. A person reads the suggestions before they are used. Please do not put personal information in a brief.',
    ]],
    ['Who sees your data', [
      '- Brands see the creator handle, post links and view counts for their own campaigns.',
      '- Creators see the brand name, the campaign brief and the videos given to them.',
      '- The public sees the campaigns a brand has agreed to list, and network totals. No personal details are in them.',
      '- Our staff see what their job needs. Each opening of payout details is recorded.',
      '- Companies that work for us: hosting, email delivery, payment and payout providers (such as Razorpay), and the AI provider above. They may use the data only to do that work.',
      '- Authorities, when the law requires it.',
      'Some of these companies process data outside India.',
    ]],
    ['How long we keep it', [
      '- Access keys to connected accounts: deleted as soon as you disconnect.',
      '- Profile, social account links and messages: while your account is open, or until you ask us to delete them.',
      '- Video files: we may delete them some time after a campaign is over, so keep your own copy. Ask us and we delete yours sooner, unless a campaign is still running.',
      '- Payments, rewards, tax and invoice records: at least 8 financial years, because Indian company and tax law requires it.',
      '- The record of important actions, such as approvals and payments, cannot be edited. We keep it to settle disputes and stop fraud.',
    ]],
    ['Delete your data', [
      'To remove a connected account: open your creator portal, go to Social accounts and choose Disconnect. The access key is deleted at once.',
      `To close your account and delete your data: write to ${SITE.email} from the email address of your account, with the subject "Delete my data". We confirm it is you, delete what the law lets us delete, and tell you what must be kept and why. We aim to finish within 30 days.`,
      'Posts already published stay on the platform until you remove them there.',
    ]],
    ['Your rights', [
      'You may ask what data we hold about you, have it corrected or completed, have it erased, withdraw consent, and name someone to act for you if you die or cannot act.',
      `Write to ${SITE.email}. If our answer does not solve the problem, you may complain to the Data Protection Board of India, or to the data protection authority where you live.`,
    ]],
    ['Security', [
      'The site uses HTTPS. Payout details and access keys are encrypted. Staff accounts need a second sign-in step, and no one person can both prepare and approve a payout. No system is perfectly safe: if a breach affects you, we will tell you and the authority as the law requires.',
    ]],
    ['Children', ['This service is for people aged 18 or older. If you believe a child has given us data, write to us and we will delete it.']],
    ['Changes', ['If we change this policy in an important way, we will tell account holders before the change applies.']],
  ] },
  cookies: { title: 'Cookie policy', summary: 'The two cookies this site uses, and nothing else.', sections: [
    ['Only what sign-in needs', [
      '- baalvion_refresh: keeps you signed in. It lasts up to 7 days and page scripts cannot read it.',
      '- baalvion-csrf: protects your sign-in from requests made by other sites. It lasts up to 1 day.',
      'Both work on controlthemarket.com and on its creators, brands and admin addresses, so you sign in once.',
      'If you open a team invitation before signing in, your browser also remembers the invitation until you join or dismiss it.',
    ]],
    ['No tracking', ['This site loads no analytics or advertising cookies. If that changes, we will ask for your consent first. Removing the two cookies signs you out.']],
  ] },
};
