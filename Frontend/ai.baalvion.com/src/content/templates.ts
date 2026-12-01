export interface Template {
  id: string;
  title: string;
  category: 'image' | 'video' | 'audio';
  model: string;
  use: string;
  prompt: string;
  params?: Record<string, string>;
}

export const TEMPLATES: Template[] = [
  { id: 'product-hero', title: 'Product hero shot', category: 'image', model: 'flux-pro-1.1', use: 'E-commerce', params: { aspect_ratio: '4:3' }, prompt: 'Studio product photograph of [your product] on a travertine plinth, soft window light from the left, shallow depth of field, neutral warm background, high-end catalogue style' },
  { id: 'instagram-post', title: 'Instagram post', category: 'image', model: 'flux-dev', use: 'Social media', params: { aspect_ratio: '3:4' }, prompt: 'Vibrant flat-lay of [subject] arranged on a pastel background, top-down, crisp shadows, playful composition with negative space for a caption' },
  { id: 'youtube-thumbnail', title: 'YouTube thumbnail', category: 'image', model: 'flux-pro-1.1', use: 'Creators', params: { aspect_ratio: '16:9' }, prompt: 'Dramatic close-up of [subject] with an expressive reaction, high contrast rim lighting, bold saturated background, cinematic, space on the right for title text' },
  { id: 'ad-banner', title: 'Ad banner background', category: 'image', model: 'flux-dev', use: 'Advertising', params: { aspect_ratio: '21:9' }, prompt: 'Wide abstract background of flowing [brand colour] silk ribbons, soft gradients, premium, minimal, lots of clean negative space on the left' },
  { id: 'logo-concept', title: 'Logo concept sketch', category: 'image', model: 'flux-pro-1.1', use: 'Branding', params: { aspect_ratio: '1:1' }, prompt: 'Minimal geometric logo concept for a company called "[name]", flat vector style, single colour on white, clean lines' },
  { id: 'interior', title: 'Interior concept', category: 'image', model: 'flux-dev', use: 'Architecture', params: { aspect_ratio: '3:2' }, prompt: 'Warm minimalist living room with lime-plaster walls, oak furniture, a large arched window at dusk, architectural photography, natural materials' },
  { id: 'cinematic-establishing', title: 'Cinematic establishing shot', category: 'video', model: 'hailuo-02-t2v', use: 'Film', prompt: 'Slow aerial drone shot rising over [location] at sunrise, mist in the valleys, golden light catching the rooftops, cinematic, smooth motion' },
  { id: 'product-spin', title: 'Product reveal', category: 'video', model: 'hailuo-02-t2v', use: 'Advertising', prompt: 'Slow 360-degree orbit around [product] on a glossy black surface, dramatic studio lighting, reflections, premium commercial look' },
  { id: 'explainer-voice', title: 'Explainer voiceover', category: 'audio', model: 'kokoro-en', use: 'Video narration', prompt: 'Meet [product]. It takes the busywork out of [task], so you can focus on what matters. Here is how it works in under a minute.' },
];
