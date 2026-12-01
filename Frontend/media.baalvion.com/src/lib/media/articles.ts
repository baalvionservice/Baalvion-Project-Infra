// Our own articles. Platform rules change: when you edit one, re-read its sources and move `checked` forward.
import type { Picture } from './photos';
import { PHOTOS } from './photos';

export interface ArticleSection {
  heading: string;
  text?: string[];
  list?: string[];
}

export interface BlogArticle {
  slug: string;
  title: string;
  summary: string;
  picture: Picture;
  published: string;
  checked: string;
  sections: ArticleSection[];
  sources: [name: string, url: string][];
}

const help = (id: string) => `https://support.google.com/youtube/answer/${id}?hl=en`;
const DAY = '2026-11-30';

export const ARTICLES: BlogArticle[] = [
  {
    slug: 'youtube-monetisation-requirements',
    title: 'YouTube monetisation now, and the changes in February 2027',
    summary: 'The Partner Programme thresholds, the review, and the higher bar for new channels from 1 February 2027.',
    picture: PHOTOS.planning,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'The thresholds today',
        text: ['To earn from ads through the YouTube Partner Programme, a channel needs 1,000 subscribers and one of these:'],
        list: ['4,000 qualified public watch hours in the last 12 months', '10 million qualified public Shorts views in the last 90 days'],
      },
      {
        heading: 'What does not count',
        text: ['Watch hours from private, unlisted or deleted videos, from ad campaigns and from the Shorts feed do not count towards the 4,000. If most of your views are Shorts, judge yourself against the Shorts route instead.'],
      },
      {
        heading: 'Numbers are only the first gate',
        text: ['You also need to follow the monetisation policies, live in a country where the programme is offered, have no active Community Guidelines strike, turn on two-step verification and link an AdSense for YouTube account. A review follows and usually takes about a month. Reaching the numbers does not guarantee a place.'],
      },
      {
        heading: 'What changes on 1 February 2027',
        text: ['New applicants will need 1,000 subscribers and either 8,000 qualified watch hours in 365 days or 20 million qualified Shorts views in 90 days. Channels already in the programme are not moved out by the new entry thresholds.', 'Members have updated terms to accept in YouTube Studio by 31 January 2027. If you are in a network as an affiliate, you accept them yourself; the network cannot do it for you.', 'Fan funding and shopping features keep a lower bar: 500 subscribers with 3,000 watch hours in a year or 3 million Shorts views in 90 days.'],
      },
      {
        heading: 'Why channels are turned down',
        text: ['Reviewers look at your main theme, your most viewed and newest videos, where your watch time comes from, your titles and thumbnails and your About text. Two rules catch many channels.'],
        list: ['Reused content: other people’s material without significant commentary or change of your own. Having permission does not by itself satisfy this rule.', 'Inauthentic content: templated or mass-produced videos, such as slideshows or scrolling text with little added value.'],
      },
      {
        heading: 'If you are rejected',
        text: ['You can appeal within 21 days. Otherwise fix the cause and apply again after 30 days. After a second rejection the wait is 90 days.'],
      },
      {
        heading: 'Income that does not wait for ad revenue',
        text: ['Ads are one source, and for a small channel often not the first. A brand will look at who watches you and how they respond more than at one big number. Whatever you choose, say clearly when you were paid or given something.'],
        list: ['Sponsored videos and mentions agreed directly with a company', 'Affiliate links, disclosed next to the link', 'Your own products, courses or services', 'Memberships and Super Thanks once you meet the fan funding bar'],
      },
      {
        heading: 'A checklist before you apply',
        list: ['Remove or rework videos built mostly from other people’s footage or music', 'Rewrite titles and thumbnails that promise something the video does not show', 'Fill in the channel description so a reviewer understands what you make', 'Publish something recently: a channel with no uploads or posts for six months or more can lose monetisation', 'Keep proof of licences for music and clips in one folder'],
      },
    ],
    sources: [['Partner Programme overview', help('72851')], ['Changes to the Partner Programme', help('12843009')], ['Monetisation policies', help('1311392')]],
  },
  {
    slug: 'what-a-youtube-mcn-does',
    title: 'What a YouTube MCN does, and what to ask before you join one',
    summary: 'Linking, payments, responsibility and leaving: the parts to understand before you sign with a network.',
    picture: PHOTOS.crew,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'The short definition',
        text: ['A multi-channel network, or MCN, is a company that works with many YouTube channels and offers services such as audience development, monetisation support and sales. It is not part of YouTube.'],
      },
      {
        heading: 'Linking changes who pays you',
        text: ['When your channel is linked to a network as an affiliate, YouTube pays the network and the network pays you. Your share and your payment date therefore come from your agreement with the network. Read that part twice.'],
      },
      {
        heading: 'You still deal with YouTube',
        text: ['Every affiliate channel must be in the Partner Programme and accept its terms. A channel cannot use a network to get round the thresholds.'],
      },
      {
        heading: 'The network carries responsibility too',
        text: ['A network with Content Manager access is responsible for its linked channels following YouTube’s rules. It can be warned, lose features or be removed. Expect a good network to refuse channels, and to ask about your music and footage rights.'],
      },
      {
        heading: 'Questions to put in writing',
        list: ['What exactly will you do for my channel, and who will do it?', 'What share do you take, and of which income?', 'When do you pay, in which currency, and is there a minimum?', 'How long is the term and how much notice do I need to leave?', 'What happens to my earnings and access after I leave?', 'Are you an approved network today, and can I check that?'],
      },
      {
        heading: 'Where we stand',
        text: ['Baalvion Media is not yet an approved YouTube network and does not have Content Manager or Content ID access. Our work today is management, support and brand partnerships under written agreements.'],
      },
      {
        heading: 'When you may not need one',
        text: ['If your channel earns steadily, has no rights problems and you already handle brands yourself, a share of your income may buy very little. Ask what would change in the first three months, and compare that with the cost.'],
      },
      {
        heading: 'Reasons to walk away',
        list: ['Anyone asks for your password or a sign-in code', 'Views, subscribers or income are guaranteed', 'A badge or partner title is shown that nobody can verify', 'There is no written exit clause', 'You are pushed to sign before you can read the agreement', 'The company offers to claim content that you do not own'],
      },
    ],
    sources: [['MCN overview', help('2737059')], ['Partner Programme for MCN affiliates', help('6335810')], ['Partner earnings', help('72902')], ['Content Manager responsibilities', help('9142671')]],
  },
  {
    slug: 'content-id-and-your-rights',
    title: 'Content ID: who can use it, and what to do if you cannot',
    summary: 'Content ID is limited to rights owners YouTube accepts. Here is what it needs and what other creators can do.',
    picture: PHOTOS.archive,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'What it does',
        text: ['Content ID compares uploads against audio and video files supplied by rights owners. A match creates a claim. Depending on the owner’s settings, the video can be blocked, monetised for the owner or tracked, and this can differ by country.'],
      },
      {
        heading: 'Who can have it',
        text: ['YouTube grants it to owners who hold exclusive rights to the material, can show evidence and have a real need for it. Approved owners sign an agreement that only exclusive material may be used as a reference.'],
      },
      {
        heading: 'Material that usually does not qualify',
        list: ['Mashups, compilations, “best of” edits and remixes', 'Video game footage, software screens and trailers', 'Music or video you licensed without exclusivity', 'Unlicensed material', 'Recordings of performances such as concerts, events and speeches'],
      },
      {
        heading: 'If you do not qualify',
        text: ['You can still ask YouTube to remove copies of your work with the copyright complaint form, and YouTube offers the Copyright Match Tool to channels it makes eligible. A removal request is a legal statement, so send one only for work you really own.'],
      },
      {
        heading: 'Build your evidence now',
        text: ['Whatever route you use, keep project files, raw footage, dated drafts, composer and performer agreements and licences, filed by work. It is far easier to collect them today than during a dispute.'],
      },
      {
        heading: 'If a claim lands on your video',
        text: ['A Content ID claim is not the same as a copyright strike. Read the notice, find the part of the video named and check what permission you have before disputing.'],
      },
      {
        heading: 'A record to keep for each work',
        list: ['Title and a link to where you first published it', 'Who wrote, filmed, composed or performed it', 'Date of creation and the original project files', 'Written agreements with everyone who contributed', 'Any licence you have granted to someone else, and until when', 'Countries where your rights apply, if not worldwide'],
      },
      {
        heading: 'Music in your own videos',
        text: ['Most surprises come from music. A track being free to download does not mean it is free to use, and a licence for personal use may not cover a monetised or sponsored video. Save the licence text and the date you obtained it.'],
      },
      {
        heading: 'Do not claim what is not yours',
        text: ['Wrong claims harm other creators and can cost the claimant access. If a work uses someone else’s material without an exclusive right, leave it out of any claim.'],
      },
    ],
    sources: [['How Content ID works', help('2797370')], ['Qualifying for Content ID', help('1311402')]],
  },
  {
    slug: 'youtube-search-titles-and-tags',
    title: 'YouTube search: titles and descriptions matter, tags less',
    summary: 'How search weighs your video, where to put the words people use, and why tag stuffing is a mistake.',
    picture: PHOTOS.creatorCamera,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'What search looks at',
        text: ['YouTube says search ranking depends on how well the title, description and video itself match what was typed, and on which videos viewers engage with for that search. It is not a list of the most viewed videos.'],
      },
      {
        heading: 'Start from the viewer’s words',
        text: ['Write down what a person would type before they know your channel exists. Type the beginning of it into the YouTube search box and note the suggestions. Pick the phrase that honestly describes your video.'],
      },
      {
        heading: 'Title',
        text: ['Say what the video is, early, in plain language. Avoid titles that promise what the video does not deliver, and avoid shouting in capitals. Changing a title or thumbnail can change how a video performs, so change one at a time and watch the result.'],
      },
      {
        heading: 'Description',
        text: ['Put a clear summary in the first lines, in sentences. Add chapters, sources and credits below. A block of repeated keywords reads as spam, and piling tags into the description breaks YouTube’s rules.'],
      },
      {
        heading: 'Tags',
        text: ['YouTube says tags play a minor part. They help mainly when people often misspell the subject or a name. Add a few accurate ones and move on.'],
      },
      {
        heading: 'Regional languages',
        text: ['If your viewers search in Hindi, Tamil, Bengali or another language, write the title the way they type it, including the script or romanised spelling they use. Check the search suggestions in that form too.'],
      },
      {
        heading: 'An example',
        text: ['A cooking channel films a paneer dish. A title such as “My Sunday kitchen special” tells search very little. “Paneer butter masala at home, without cream” names the dish people look for and says what is different. The description can then add the ingredients, the cooking time and the chapters.'],
      },
      {
        heading: 'After publishing',
        text: ['A few weeks later, open the video’s analytics and look at where viewers came from. If search is one of the sources, read the terms they used. When people arrive for a question you only half answer, that is your next video.'],
      },
      {
        heading: 'Checklist',
        list: ['The title says what the video is in words a viewer uses', 'The thumbnail matches the title and the content', 'The first two lines of the description make sense on their own', 'Chapters are added for longer videos', 'A few accurate tags, no more'],
      },
    ],
    sources: [['Search and discovery help', help('141805')], ['Tags', help('146402')]],
  },
  {
    slug: 'when-your-viewers-are-on-youtube',
    title: 'When your viewers are on YouTube: reading the chart',
    summary: 'Where to find it, what period it covers and why publishing time is not a growth trick.',
    picture: PHOTOS.cityPhotographer,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'Where to find it',
        text: ['Open YouTube Studio, choose Analytics, then the Audience tab. The report shows when your viewers were online across YouTube during the last 28 days, not only when they watched you.'],
      },
      {
        heading: 'Use it for live and premieres',
        text: ['A live stream or premiere needs people present at that moment, so choose a strong period from the chart. Tell viewers the time in advance and repeat it in the same slot long enough to learn something.'],
      },
      {
        heading: 'Do not expect it to lift ordinary uploads',
        text: ['YouTube says publish time is not known to affect how a video does in the long run. It also says it has found no link between the gap between uploads and growth in views. A schedule is worth keeping because you and your audience can rely on it, not because the clock changes the ranking.'],
      },
      {
        heading: 'Better questions from the same tab',
        list: ['Are returning viewers growing, or only first-time viewers?', 'Which countries and subtitle languages show up, and should you add subtitles?', 'What else does your audience watch, and what does that suggest you try?', 'Which formats do they watch: long videos, Shorts or live?'],
      },
      {
        heading: 'A simple test for live streams',
        text: ['Pick one strong slot from the chart. Run four streams there with a similar kind of topic, announcing each one in advance. Then try a second slot for four streams. Compare how many people joined and how long they stayed. One stream proves very little, because the topic may matter more than the hour.'],
      },
      {
        heading: 'For ordinary uploads',
        text: ['Choose a time you can keep without rushing the edit. Leave room to check captions, the thumbnail and end screens before the video goes out. A mistake published on time costs more than a good video published an hour later.'],
      },
      {
        heading: 'If your audience is abroad',
        text: ['Look at the top geographies in the same tab. If many viewers are in another country, a time that suits you may be the middle of their night. For live streams, say the time with its time zone.'],
      },
    ],
    sources: [['Understand your audience', help('9314416')], ['Search and discovery help', help('141805')]],
  },
  {
    slug: 'storytelling-and-audience-retention',
    title: 'YouTube storytelling and your retention graph',
    summary: 'A simple way to shape a video, then check the first 30 seconds, the dips and the spikes.',
    picture: PHOTOS.videographer,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'Know the question your video answers',
        text: ['Before filming, write one sentence: what does the viewer want to find out? “Can this bike take me to Spiti?” holds attention in a way that “my trip” does not. Everything in the edit either moves towards the answer or can go.'],
      },
      {
        heading: 'A shape that works for most videos',
        list: ['Open on the question or the moment of doubt, not on a long welcome', 'Say what is at stake', 'Move through attempts, each one changing something', 'Give the answer you promised, then stop'],
      },
      {
        heading: 'Read the graph',
        text: ['In YouTube Studio, open a video’s analytics and find the audience retention report. It marks four things. Intro is the share still watching after 30 seconds. Top moments are where almost nobody left. Spikes were rewatched or shared. Dips were skipped or abandoned.', 'The highlights need a video of at least a minute with at least 100 views, and data can take a day or two to appear.'],
      },
      {
        heading: 'Change one thing at a time',
        text: ['If many leave in the first 30 seconds, compare what the title promised with what the opening shows. If there is a dip at the same kind of moment in several videos, such as a sponsor read or a recap, shorten or move it. Compare videos of similar length.'],
      },
      {
        heading: 'Honesty still matters',
        text: ['Do not stretch a result across ten minutes to protect watch time, or invent drama. Viewers learn quickly which channels waste their time. When a video is sponsored, say so clearly.'],
      },
      {
        heading: 'An example',
        text: ['A travel creator plans a video about a mountain road. The first cut opens with a greeting, packing and two minutes of highway. The second opens on the washed-out stretch where turning back looks likely, then returns to the start. Nothing is invented: the order simply lets the viewer know why to stay.'],
      },
      {
        heading: 'Before you export',
        list: ['Can a stranger tell in the first ten seconds what they will get?', 'Does every part change something or answer something?', 'Have you cut repeated explanations?', 'Is the sound clear on a phone speaker?', 'Does the ending deliver what the title promised?'],
      },
    ],
    sources: [['Key moments for audience retention', help('9314415')]],
  },
  {
    slug: 'set-up-your-youtube-channel-page',
    title: 'Setting up your channel page: picture, banner, handle and links',
    summary: 'Current image sizes, the banner safe area and the limits on changing your name or handle.',
    picture: PHOTOS.creatorDesk,
    published: DAY,
    checked: DAY,
    sections: [
      {
        heading: 'Profile picture',
        text: ['Upload a JPG, PNG, BMP or non-animated GIF of up to 15 MB. It displays as small as 98 by 98 pixels, so use a face or a simple mark that still reads at that size.'],
      },
      {
        heading: 'Banner',
        text: ['The minimum is 2048 by 1152 pixels, and 2560 by 1440 is recommended, especially for television screens. The file limit is 6 MB. Screens crop the banner differently, so keep text and logos inside the central safe area, which is 1235 by 338 pixels at the minimum size.'],
      },
      {
        heading: 'Name and handle',
        text: ['Each can be changed twice in 14 days. Changing the name removes a verification badge, so decide carefully if you have one.'],
      },
      {
        heading: 'Description and links',
        text: ['State what the channel covers, for whom and how often you publish. Monetisation reviewers read this text too. You can show up to 14 links on the channel’s home tab; keep only the ones you want a viewer to follow.'],
      },
      {
        heading: 'Video watermark',
        text: ['A square image of at least 150 by 150 pixels and under 1 MB can appear on your videos, either throughout, from a chosen time or in the last 15 seconds. It does not show on videos set as made for kids.'],
      },
      {
        heading: 'Before you finish',
        list: ['Turn on two-step verification on the Google account', 'Check who has access to the channel and remove anyone who should not', 'Add a business email that you actually read'],
      },
      {
        heading: 'A sensible order of work',
        list: ['Decide the channel name and handle first, because changes are limited', 'Upload the profile picture and check it at a small size', 'Design the banner with the text inside the safe area, then view it on a phone and a television if you can', 'Write the description', 'Add only the links you want followed', 'Open the channel as a signed-out visitor and read it as a stranger would'],
      },
      {
        heading: 'What a new visitor should learn',
        text: ['In a few seconds: what the channel is about, who it helps and what to watch first. If someone has to scroll through your uploads to work that out, tighten the banner text and the first lines of the description, and group videos into clearly named playlists.'],
      },
    ],
    sources: [['Channel branding', help('10456525')], ['Channel profile', help('2972003')]],
  },
];
