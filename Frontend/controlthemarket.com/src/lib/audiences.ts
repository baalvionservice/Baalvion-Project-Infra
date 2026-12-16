// One entry per audience page (/for/<slug>). Say only what the product does today.
export type Audience = { slug: string; name: string; title: string; description: string; h1: string; lead: string; video: string; edits: string[]; questions: [string, string][] };

const noGuarantee: [string, string] = ['Do you guarantee views?', 'No. Views depend on the video, the platform and the audience. We report the views we can check, and label any estimate as an estimate.'];
const whoPosts: [string, string] = ['Who posts the videos?', 'Creators who were accepted into your campaign, from their own social accounts, with the advertising disclosure you agreed. We review what they post.'];
const cost: [string, string] = ['What does it cost?', 'Versions are made with credits from a plan or a pack, listed on the pricing page. A creator campaign has its own reward budget, and you see the price before you pay.'];

export const AUDIENCES: Audience[] = [
  {
    slug: 'apps', name: 'Apps', title: 'Promote your app with creator videos',
    description: 'Turn one app demo into many versions and have creators post them from their own accounts, within a budget you set.',
    h1: 'Promote your app with creator videos', lead: 'Start with one screen recording or demo. Make many versions with different opening lines and looks, and let creators post them.',
    video: 'a screen recording of the one thing your app does best', edits: ['Open with the problem your app solves', 'Try a different first line in each version', 'Say clearly where to download it'],
    questions: [['Can you count app installs?', 'No. We report checked views and budget used. Use your app store or analytics tool to count installs.'], whoPosts, cost, noGuarantee],
  },
  {
    slug: 'games', name: 'Games', title: 'Promote your game with creator videos',
    description: 'Turn one gameplay clip into many versions and have creators post them, with a fixed reward budget and checked view reporting.',
    h1: 'Get your game in front of new players', lead: 'One strong gameplay moment can be cut into many versions. Creators post them from their own accounts.',
    video: 'a short gameplay moment that makes sense without sound', edits: ['Put the best moment first', 'Ask a question the player wants to answer', 'Show the game name and platform'],
    questions: [['Can creators add their own reaction?', 'Only if your brief allows it. You set what may be changed and what may not.'], whoPosts, cost, noGuarantee],
  },
  {
    slug: 'shops', name: 'Shops and products', title: 'Promote your shop or product with creator videos',
    description: 'Show your product in many versions of one video, posted by creators with a clear advertising disclosure.',
    h1: 'Show your product to more people', lead: 'Film your product once. Make versions for different buyers and have creators post them.',
    video: 'your product in use, filmed close and in good light', edits: ['Lead with what the buyer gets', 'Make one version for each kind of buyer', 'Say where to buy it'],
    questions: [['Can I stop creators making claims about my product?', 'Yes. You list the claims that are not allowed, and posts are reviewed.'], whoPosts, cost, noGuarantee],
  },
  {
    slug: 'music', name: 'Music and artists', title: 'Promote your music with creator videos',
    description: 'Turn one clip of your song into many versions and have creators post them on short-video platforms.',
    h1: 'Put your song on more accounts', lead: 'Upload one clip. Make versions with different lines and looks, and have creators post them.',
    video: 'the 15 to 30 seconds of the song people remember, with a picture or performance', edits: ['Start on the hook of the song', 'Put a line of the lyrics on screen', 'Name the song and artist'],
    questions: [['Who needs the rights to the music?', 'You do. Only upload music and video you own or have permission to use.'], whoPosts, cost, noGuarantee],
  },
  {
    slug: 'personal-brands', name: 'Personal brands', title: 'Grow your personal brand with creator videos',
    description: 'For founders, coaches, podcasters and public figures: make many versions of one video and have creators post them.',
    h1: 'Get known beyond your own followers', lead: 'Founders, coaches, podcasters and public figures: take one good clip and put versions of it on other accounts.',
    video: 'one clear idea said in under a minute', edits: ['Open with your strongest sentence', 'Add captions, since many people watch without sound', 'Put your name on screen'],
    questions: [['Do I need a company?', 'Tell us who you are when you sign up. If you are not sure you can join, write to us first.'], whoPosts, cost, noGuarantee],
  },
];
