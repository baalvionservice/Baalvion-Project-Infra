export const TASK_LABEL: Record<string, string> = {
  text_to_image: 'Image generation', image_to_image: 'Image editing', inpaint: 'Inpainting', upscale: 'Image enhancement',
  remove_background: 'Background removal', text_to_video: 'Video generation', image_to_video: 'Image to video', video_edit: 'Video editing',
  text_generation: 'Text generation', sound_effect: 'Sound effects', music: 'Music', text_to_speech: 'Text to speech',
  transcribe: 'Speech to text', voice: 'Voice', image_to_3d: 'Image to 3D', other: 'Other',
};

export const MODE_LABEL = { auto: 'Auto', best_quality: 'Best quality', lowest_cost: 'Lowest cost' } as const;
export type Mode = keyof typeof MODE_LABEL;
