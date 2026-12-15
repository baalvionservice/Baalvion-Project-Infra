// What each page does, in plain words: how to use it, what you get, and what you will not get.
// Written from what the tools actually do. If a tool changes, change its entry in the same commit.
export interface ToolHelp { how: string[]; get: string[]; not: string[] }

const SNAP = 'It shows what YouTube returned when we checked, not a promise of a ranking.';
const NOREV = 'Other channels’ earnings. Public YouTube data cannot show them.';

export const toolHelp: Record<string, ToolHelp> = {
  '/projects': { how: ['Press New project and give it a name.', 'Add your channel, keywords and competitors to it.'], get: ['One place that groups a channel, its keywords and its competitors.'], not: ['Anything the project does not contain: it only groups what you add.'] },
  '/dashboard': { how: ['Pick 7 or 30 days at the top.', 'Press Connect YouTube to see your own numbers.', 'Follow the “next step” prompts.'], get: ['Your saved keywords with their scores, and your own channel views and subscribers once connected.', 'What to do next.'], not: ['Numbers for a channel you have not connected.', 'Revenue unless YouTube returns it for your channel.'] },
  '/audit': { how: ['Paste a channel link or pick one of yours.', 'Read the fixes in the order shown: the first matter most.'], get: ['A check of the channel’s recent uploads and the fixes worth doing first.'], not: ['A score that guarantees growth.', NOREV] },
  '/rank': { how: ['Enter a video or channel and the keyword.', 'Choose the country.', 'Come back to see the position change day by day.'], get: ['Where the video appears in YouTube search for that keyword and country, over time.'], not: ['Your position for every viewer: YouTube shows different results to different people.'] },
  '/channels': { how: ['Open any channel by its link for public numbers.', 'Press Connect a YouTube channel to see your private numbers.'], get: ['Public numbers for any channel.', 'Your own views, watch time and subscribers after you connect, refreshed daily.'], not: ['Private numbers for channels you do not own.', 'Anything changed on your channel: access is read-only.'] },
  '/outliers': { how: ['Set country, format, size and how many times bigger than the channel a video must be.', 'Open a card to see the title, thumbnail and any title changes.', 'Study the idea. Never copy the video.'], get: ['Videos from small channels that got far more views than the channel’s size would suggest.'], not: ['A guarantee that the same idea will work for you.', 'Videos YouTube did not return in our searches: the list comes from searches made here.'] },
  '/compare': { how: ['Add two or more channels by link.'], get: ['Channels side by side on public numbers: subscribers, views and growth.'], not: [NOREV, 'Private numbers.'] },
  '/top-videos': { how: ['Paste a channel link.'], get: ['The most-watched videos of that channel.'], not: ['Watch time or earnings of a channel you do not own.'] },
  '/gap': { how: ['Add your channel and a few competitors.'], get: ['Tags and topics competitors use that you do not.'], not: ['Proof that adding a tag will raise views.'] },
  '/niches': { how: ['Read the verdict on each topic: Enter, Wait or Avoid.', 'Open one to see the videos behind the verdict.', 'Check Rising now for topics that are growing.'], get: ['A plain verdict on searched topics and the evidence for it.'], not: ['A promise of success. A verdict is a guide.', 'Topics nobody has searched here yet.'] },
  '/explore': { how: ['Type a keyword and choose a country.', 'Read the verdict, the opportunity score, and the videos that rank.', 'Check the tags, hashtags and the best time to post.'], get: ['Who ranked, the tags and hashtags the winners use, when winning videos were posted, and an opportunity score for small channels.', 'A saved copy loads instantly if someone searched recently.'], not: [SNAP, 'Search volume or revenue. We do not show them.', 'A “best time to post” when fewer than eight qualifying videos exist: it says there is not enough data.'] },
  '/shorts': { how: ['Type a topic and a country.'], get: ['What small channels get from Shorts on that topic.'], not: [SNAP] },
  '/long-form': { how: ['Type a topic and a country.'], get: ['The same reading as Shorts research, for long videos.'], not: [SNAP] },
  '/hidden': { how: ['Pick a topic area and a country.'], get: ['Topics where small channels beat their own size.'], not: ['A guarantee that the topic stays open.'] },
  '/micro-niches': { how: ['Type a broad topic.'], get: ['Narrower topics inside it, with an opening reading for each.'], not: ['Topics with too little data to judge. They are marked as thin.'] },
  '/publishing-time': { how: ['Run a search first.', 'Read the days and hours shown, in your time zone and the channel’s country.'], get: ['The days and hours when videos that beat their channel’s size were published.'], not: ['A result with too few videos: it says there is not enough data instead of guessing.'] },
  '/trending': { how: ['Pick a country.', 'Read the list and the tags and hashtags used most.'], get: ['YouTube’s own most-popular list for that country, with the tags and hashtags that appear most.'], not: ['A live feed: it refreshes at most once an hour.', 'Topics that are not on YouTube’s own list.'] },
  '/tracking': { how: ['Save a keyword first.', 'Use Check next to re-check it.'], get: ['How a saved keyword’s opportunity score changes over time.'], not: ['A score for days when you did not check.'] },
  '/strategy': { how: ['Pick your saved keywords.', 'Sort them into groups.'], get: ['A simple content plan built from your keywords.'], not: ['New data: it only organises what you saved.'] },
  '/account': { how: ['Open a saved keyword to check it again.', 'Remove what you no longer need.'], get: ['Your saved keywords and tracked channels.'], not: ['More than your plan allows: you keep what you saved but cannot add past the limit.'] },
  '/seo-check': { how: ['Paste your title, description and tags.'], get: ['Checks and suggestions before you publish.'], not: ['A promise of rank. It checks the writing, not YouTube’s algorithm.'] },
  '/analyzer': { how: ['Paste a title and upload a thumbnail.'], get: ['A preview and a clarity check of the title and thumbnail.'], not: ['A prediction of clicks.'] },
  '/thumbnails': { how: ['Type your video title and pick a style.', 'Check the result at phone size.'], get: ['A thumbnail you can edit and check.'], not: ['Pictures when the picture service is off or your credits are used up.'] },
  '/clips': { how: ['Upload your own video.', 'Pick the moments to cut.'], get: ['Vertical or square clips with captions, from your own video.'], not: ['Clips from videos you do not own.'] },
  '/ai': { how: ['Choose the tool: ideas, titles or script outline.', 'Describe your video.'], get: ['Ideas, titles and outlines. They use monthly credits and are part of the Pro plans.'], not: ['Facts about other channels’ earnings.', 'Unlimited use: credits run out each month.'] },
  '/workspace': { how: ['Add an idea, then move it across the board.', 'Invite your team under Team.'], get: ['A board, calendar and checklists from idea to published, with approvals.'], not: ['Publishing to YouTube for you: you publish on YouTube yourself.'] },
  '/protect': { how: ['Paste or describe the video you plan to publish.'], get: ['A check for policy and copyright risks.'], not: ['Legal advice, or a guarantee that YouTube will accept the video.'] },
  '/business': { how: ['Add a deal, its deliverables and its invoice.'], get: ['A media kit, an enquiry inbox and a deal tracker.'], not: ['Payment collection: it tracks deals, it does not take money.'] },
  '/reports': { how: ['Pick a template or build your own.', 'Save, export, print or download CSV or PDF.'], get: ['Reports from your own saved data.'], not: ['Data you have not saved or connected.'] },
  '/tools': { how: ['Type what you want to do.', 'Open the tool that matches.'], get: ['A list of every working tool.'], not: ['Tools that are not built yet: none are listed.'] },
  '/apps': { how: ['Open a module to see what it adds.'], get: ['Modules you can switch on.'], not: ['Modules outside your plan.'] },
  '/extension': { how: ['Install the extension.', 'Press Connect here, and paste the code into the extension.', 'Open YouTube and press the Baalvion button.'], get: ['The verdict, speed window and topic gaps on YouTube itself.'], not: ['Access to anything but research.baalvion.com: it asks only for the storage permission.'] },
  '/plan': { how: ['Compare plans.', 'Upgrade or read your invoices.'], get: ['Your plan, limits and invoices.'], not: ['Payments, while online payment is not open yet.'] },
  '/help': { how: ['Search or open an article.'], get: ['Plain answers about each tool.'], not: ['Answers to account-specific problems: use Report a problem for those.'] },
  '/not-available': { how: ['Read it before you buy a tool for the same job.'], get: ['What YouTube’s public data cannot show.'], not: ['Search volume, backlinks or other channels’ revenue.'] },
};

export const helpFor = (path: string): (ToolHelp & { key: string }) | undefined => {
  const keys = Object.keys(toolHelp).sort((a, b) => b.length - a.length);
  const key = keys.find((k) => path === k || (k !== '/dashboard' && path.startsWith(`${k}/`)));
  return key ? { ...toolHelp[key], key } : undefined;
};
