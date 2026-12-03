'use strict';
// Ready-made workflows. Each uses only step types and model tasks that exist; the ones that
// generate need a connected provider before they can run.

const TEMPLATES = [
    {
        id: 'product-campaign', name: 'Product photo to scheduled campaign', audience: 'business',
        description: 'Cut the product out, photograph it, make an advertisement, write a caption, check it all, then schedule an Instagram post.',
        definition: {
            inputs: [{ key: 'photo', label: 'Product photo', type: 'image' }, { key: 'product', label: 'Product name and what makes it good', type: 'text' }],
            steps: [
                { key: 'cutout', type: 'generate', name: 'Remove the background', config: { model: 'auto', task: 'remove_background', mode: 'lowest_cost', media: { image: 'input.photo' } } },
                { key: 'scene', type: 'generate', name: 'Product photography', config: { model: 'auto', task: 'image_to_image', mode: 'auto', prompt: 'Studio photograph of {{input.product}} on a stone plinth, soft window light', media: { image: 'steps.cutout' } } },
                { key: 'advert', type: 'generate', name: 'Advertisement', config: { model: 'auto', task: 'image_to_image', mode: 'auto', prompt: 'Advertisement for {{input.product}} with generous empty space for a headline', media: { image: 'steps.scene' } } },
                { key: 'caption', type: 'write', name: 'Write the caption', config: { action: 'caption', input: '{{input.product}}', platform: 'instagram' } },
                { key: 'check', type: 'approval', name: 'Check before it is scheduled', config: { message: 'Look at the pictures and the caption.' } },
                { key: 'draft', type: 'create_post', name: 'Make the post', config: { title: '{{input.product}}', body: '{{steps.caption}}', media: ['steps.advert'], platforms: ['instagram'] } },
                { key: 'publish', type: 'publish_post', name: 'Schedule it', config: { post: 'steps.draft', delayMinutes: 60 } },
            ],
        },
    },
    {
        id: 'long-video-to-shorts', name: 'Long video to short clips', audience: 'creator',
        description: 'Take the sound from a video, transcribe it, cut three vertical clips and draft a post with a caption written from what was said.',
        definition: {
            inputs: [{ key: 'video', label: 'Long video', type: 'video' }, { key: 'title', label: 'Title', type: 'text' }],
            steps: [
                { key: 'sound', type: 'extract_audio', name: 'Take the sound', config: { from: 'input.video' } },
                { key: 'words', type: 'generate', name: 'Transcribe', config: { model: 'auto', task: 'transcribe', mode: 'auto', media: { audio: 'steps.sound' } } },
                { key: 'clips', type: 'video_clips', name: 'Cut vertical clips', config: { from: 'input.video', count: 3, seconds: 30, aspect: '9:16' } },
                { key: 'caption', type: 'write', name: 'Write the caption', config: { action: 'caption', input: '{{input.title}}\n\nWhat was said:\n{{steps.words}}', platform: 'youtube' } },
                { key: 'check', type: 'approval', name: 'Check the clips', config: { message: 'The clips are in your library. Check them and the caption.' } },
                { key: 'draft', type: 'create_post', name: 'Draft the post', config: { title: '{{input.title}}', body: '{{steps.caption}}', media: ['steps.clips'], platforms: ['youtube', 'tiktok'] } },
            ],
        },
    },
    {
        id: 'product-launch', name: 'Product photo to social post', audience: 'business',
        description: 'Cut the product out, place it in a new scene, check it, then draft an Instagram and Facebook post.',
        definition: {
            inputs: [{ key: 'photo', label: 'Product photo', type: 'image' }, { key: 'product', label: 'Product name', type: 'text' }],
            steps: [
                { key: 'cutout', type: 'generate', name: 'Remove the background', config: { model: 'auto', task: 'remove_background', mode: 'lowest_cost', media: { image: 'input.photo' } } },
                { key: 'scene', type: 'generate', name: 'Product photography', config: { model: 'auto', task: 'image_to_image', mode: 'auto', prompt: 'Studio photograph of {{input.product}} on a stone plinth, soft window light, neutral background', media: { image: 'steps.cutout' } } },
                { key: 'check', type: 'approval', name: 'Check the picture', config: { message: 'Look at the new photograph before it goes into a post.' } },
                { key: 'draft', type: 'create_post', name: 'Draft the post', config: { title: '{{input.product}} launch', body: 'Meet {{input.product}}.', media: ['steps.scene'], platforms: ['instagram', 'facebook'] } },
            ],
        },
    },
    {
        id: 'announcement', name: 'Announcement with approval', audience: 'business',
        description: 'Turn a headline and a picture you already have into a post, with a sign-off before it is drafted. Needs no AI provider.',
        definition: {
            inputs: [{ key: 'headline', label: 'Headline', type: 'text' }, { key: 'detail', label: 'One line of detail', type: 'text' }, { key: 'picture', label: 'Picture', type: 'image' }],
            steps: [
                { key: 'copy', type: 'text', name: 'Write the caption', config: { template: '{{input.headline}}\n\n{{input.detail}}' } },
                { key: 'signoff', type: 'approval', name: 'Sign off', config: { message: 'Read the caption before the post is drafted.' } },
                { key: 'draft', type: 'create_post', name: 'Draft the post', config: { title: '{{input.headline}}', body: '{{steps.copy}}', media: ['input.picture'], platforms: ['linkedin', 'facebook'] } },
            ],
        },
    },
    {
        id: 'idea-to-video', name: 'Idea to short video', audience: 'creator',
        description: 'Generate a clip from a description, keep it in the library and draft a YouTube and TikTok post.',
        definition: {
            inputs: [{ key: 'idea', label: 'What happens in the video', type: 'text' }, { key: 'title', label: 'Video title', type: 'text' }],
            steps: [
                { key: 'clip', type: 'generate', name: 'Make the video', config: { model: 'auto', task: 'text_to_video', mode: 'auto', prompt: '{{input.idea}}' } },
                { key: 'keep', type: 'save_to_library', name: 'Keep it', config: { from: 'steps.clip' } },
                { key: 'draft', type: 'create_post', name: 'Draft the post', config: { title: '{{input.title}}', body: '{{input.title}}', media: ['steps.keep'], platforms: ['youtube', 'tiktok'] } },
            ],
        },
    },
    {
        id: 'voiceover', name: 'Script to voiceover', audience: 'creator',
        description: 'Read a script aloud and save the audio to the library.',
        definition: {
            inputs: [{ key: 'script', label: 'Script', type: 'text' }],
            steps: [
                { key: 'voice', type: 'generate', name: 'Read it aloud', config: { model: 'auto', task: 'text_to_speech', mode: 'auto', prompt: '{{input.script}}' } },
                { key: 'keep', type: 'save_to_library', name: 'Keep it', config: { from: 'steps.voice' } },
            ],
        },
    },
    {
        id: 'audio-to-post', name: 'Recording to transcript post', audience: 'creator',
        description: 'Transcribe a recording, check the words, then draft a LinkedIn post from them.',
        definition: {
            inputs: [{ key: 'recording', label: 'Audio recording', type: 'audio' }, { key: 'title', label: 'Post title', type: 'text' }],
            steps: [
                { key: 'words', type: 'generate', name: 'Transcribe', config: { model: 'auto', task: 'transcribe', mode: 'auto', media: { audio: 'input.recording' } } },
                { key: 'check', type: 'approval', name: 'Check the transcript', config: { message: 'Fix anything misheard in the post before publishing.' } },
                { key: 'draft', type: 'create_post', name: 'Draft the post', config: { title: '{{input.title}}', body: '{{steps.words}}', platforms: ['linkedin'] } },
            ],
        },
    },
];

module.exports = { TEMPLATES };
