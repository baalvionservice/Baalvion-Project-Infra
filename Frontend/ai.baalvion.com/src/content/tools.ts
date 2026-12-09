import type { Category } from '@/lib/types';

export interface Tool {
  slug: string;
  nav: string;
  title: string;
  h1: string;
  lede: string;
  category: Category | null;
  studioHref: string | null;
  tasks: string[];
  points: { title: string; body: string }[];
  faqs: { q: string; a: string }[];
  available: boolean;
}

export const TOOLS: Tool[] = [
  {
    slug: 'ai-image-generator', nav: 'Image', category: 'image', studioHref: '/create/image', available: true,
    title: 'AI Image Generator', h1: 'Turn a sentence into a finished image.',
    lede: 'Describe what you want and generate up to four variations at once. Draft fast, then switch to a sharper model for the keeper.',
    tasks: ['text_to_image', 'image_to_image', 'inpaint', 'upscale', 'remove_background'],
    points: [
      { title: 'Several models, one place', body: 'Fast draft models for exploring, premium models for final detail. The cost of each is shown before you press generate.' },
      { title: 'Edit what you already have', body: 'Upload a picture and restyle it, repaint a masked area, upscale it up to 4x or cut out the background.' },
      { title: 'Keep every result', body: 'Everything you make is saved to your private history. Favourite it, file it into a project or download it.' },
    ],
    faqs: [
      { q: 'How much does an image cost?', a: 'It depends on the model and the resolution. The studio shows the exact number of credits before you generate, and you are never charged more than that figure.' },
      { q: 'Can I use the images commercially?', a: 'Each model shows its licence status in the studio. Models are only offered when their provider lists commercial use; check our Terms for your own obligations.' },
      { q: 'What happens if a generation fails?', a: 'The credits reserved for it are returned to your balance automatically.' },
    ],
  },
  {
    slug: 'ai-video-generator', nav: 'Video', category: 'video', studioHref: '/create/video', available: true,
    title: 'AI Video Generator', h1: 'Cinematic video from a prompt or a still.',
    lede: 'Write a scene or animate an image you already have. Videos render in the background, so you can keep working while they generate.',
    tasks: ['text_to_video', 'image_to_video'],
    points: [
      { title: 'Text or image to video', body: 'Start from a description, or give the model a first frame and describe the motion.' },
      { title: 'Runs in the background', body: 'Video takes minutes, not seconds. Start a render, close the tab, and find it in your history when it is ready.' },
      { title: 'Know the cost first', body: 'Video is priced by the second. The studio shows the total before you start, and failed renders are refunded.' },
    ],
    faqs: [
      { q: 'How long does a video take?', a: 'Usually a few minutes, depending on the model and how busy it is. The studio shows a typical time for each model.' },
      { q: 'What lengths are available?', a: 'Each model offers its own set of durations, shown in the studio. Longer clips cost proportionally more.' },
    ],
  },
  {
    slug: 'ai-voice-generator', nav: 'Voice', category: 'audio', studioHref: '/create/audio?task=text_to_speech', available: true,
    title: 'AI Voice Generator', h1: 'Natural voiceovers from a script.',
    lede: 'Paste a script, pick a voice and a speed, and download studio-ready audio for videos, ads and explainers.',
    tasks: ['text_to_speech'],
    points: [
      { title: 'Twenty voices', body: 'A range of American English voices with adjustable speed.' },
      { title: 'Priced by length', body: 'Text to speech is billed by the number of characters, so short lines cost almost nothing.' },
      { title: 'Download and reuse', body: 'Audio is saved to your history and can be downloaded at any time.' },
    ],
    faqs: [{ q: 'Which languages are supported?', a: 'American English today. More languages will appear in the studio as we add models for them.' }],
  },
  {
    slug: 'ai-audio-generator', nav: 'Audio', category: 'audio', studioHref: '/create/audio', available: true,
    title: 'AI Audio Generator', h1: 'Speech, transcripts and sound, generated.',
    lede: 'Turn text into speech, transcribe recordings, and create sound effects, all from the same workspace.',
    tasks: ['text_to_speech', 'transcribe', 'sound_effect'],
    points: [
      { title: 'Text to speech', body: 'Natural narration from any script.' },
      { title: 'Transcription', body: 'Upload an MP3, WAV, OGG or M4A file and get the words back as text, or translated to English.' },
      { title: 'Sound effects', body: 'Short effects and ambient loops, where the model is enabled for your account.' },
    ],
    faqs: [{ q: 'Why is a model marked unavailable?', a: 'Some models are switched off until we have confirmed their pricing or licence terms. They appear in the studio once they are ready.' }],
  },
  {
    slug: 'ai-music-generator', nav: 'Music', category: null, studioHref: null, available: false,
    title: 'AI Music Generator', h1: 'Music generation is on the way.',
    lede: 'We will only offer music generation through providers whose licences permit commercial use of the output. That provider is not connected yet, so there is nothing to generate here today.',
    tasks: [],
    points: [
      { title: 'Licensed or not at all', body: 'Music carries more rights questions than any other medium. We would rather ship it late than ship it on terms you cannot rely on.' },
      { title: 'Need sound now?', body: 'Short sound effects and ambient loops are available in the audio studio where the model is enabled.' },
    ],
    faqs: [],
  },
  {
    slug: 'ai-3d-generator', nav: '3D', category: '3d', studioHref: '/create/3d', available: true,
    title: 'AI 3D Generator', h1: 'One image in, a 3D model out.',
    lede: 'Upload a picture of an object, or generate one first, and get back a GLB mesh you can drop into a game engine, a viewer or a 3D printer workflow.',
    tasks: ['image_to_3d'],
    points: [
      { title: 'Image to 3D', body: 'Clean, centred product shots on a plain background give the best meshes.' },
      { title: 'Text to 3D in two steps', body: 'Generate an image of the object first, then send that image straight to the 3D model.' },
      { title: 'Ready to use', body: 'Download a GLB file that opens in Blender, Unity, Unreal and most 3D viewers.' },
    ],
    faqs: [{ q: 'What format do I get?', a: 'GLB (binary glTF), which most 3D tools and engines open directly.' }],
  },
  {
    slug: 'ai-product-photography', nav: 'Product photos', category: 'image', studioHref: '/create/image?task=image_to_image', available: true,
    title: 'AI Product Photography', h1: 'Studio product shots without the studio.',
    lede: 'Cut your product out of its background, then restage it in any scene you can describe.',
    tasks: ['remove_background', 'image_to_image', 'upscale'],
    points: [
      { title: 'Clean cut-outs', body: 'Remove the background from a phone photo of your product in one step.' },
      { title: 'New scenes', body: 'Use image to image to place the product on marble, in a kitchen, or on a beach at sunset.' },
      { title: 'Print-ready', body: 'Upscale the final shot up to 4x for listings and print.' },
    ],
    faqs: [{ q: 'Will the product look exactly the same?', a: 'Image-to-image keeps the layout and lets you control how much changes. For exact fidelity, use a low change strength and check the result before publishing.' }],
  },
];

export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug) ?? null;
