'use strict';
// First-time contents of ai.models. Applied once per model: after that the database row is the
// truth and admins edit it; re-running never overwrites. Provider ids, parameter names and
// prices were read from each provider's documentation on 2026-11-29 (see MODEL_REGISTRY.md).

const ASPECTS = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16', '21:9'];

const prompt = (max = 2000, label = 'Prompt') => ({ name: 'prompt', type: 'text', required: true, min: 1, max, label });
const seedParam = { name: 'seed', type: 'int', min: 0, max: 2147483647, label: 'Seed', advanced: true };
const aspect = { name: 'aspect_ratio', type: 'enum', values: ASPECTS, default: '1:1', label: 'Aspect ratio' };
const quality = { name: 'quality', type: 'enum', values: ['standard', 'hd'], default: 'standard', label: 'Resolution', labels: { standard: '1 MP', hd: '2 MP' } };
const numImages = { name: 'num_images', type: 'int', min: 1, max: 4, default: 1, label: 'Images' };
const sourceImage = (label = 'Source image', name = 'image') => ({ name, type: 'media', media: 'image', required: true, label });
const duration = (values, def = values[0]) => ({ name: 'duration', type: 'enum', values, default: def, label: 'Length (seconds)' });

const falImages = { kind: 'image', list: 'images', url: 'url', width: 'width', height: 'height', contentType: 'content_type', nsfw: 'has_nsfw_concepts' };
const falImage = { kind: 'image', list: 'image', url: 'url', width: 'width', height: 'height', contentType: 'content_type' };
const falVideo = { kind: 'video', list: 'video', url: 'url', contentType: 'content_type' };
const falAudio = (key) => ({ kind: 'audio', list: key, url: 'url', contentType: 'content_type' });
const falMesh = { kind: 'model3d', list: 'model_mesh', url: 'url', contentType: 'content_type' };
const replicateImages = { kind: 'image', list: 'output' };
const runwareImages = { kind: 'image', list: 'data', url: 'imageURL', itemNsfw: 'NSFWContent' };

const FAL_COMMERCIAL = 'fal.ai lists commercial use for this endpoint.';
const price = (unit, usdMicros, extra = {}) => ({ unit, usdMicros, ...extra });

function falFlux({ id, name, endpoint, usd, steps, tier, description, licence = FAL_COMMERCIAL, sort }) {
    return {
        id, family: id, provider: 'fal', providerModelId: endpoint, name, tier, description, media: 'image', task: 'text_to_image', sort,
        params: [prompt(), aspect, quality, numImages, seedParam],
        inputMap: { prompt: '$prompt', image_size: '$size', num_images: '$num_images', seed: '$seed', ...(steps ? { num_inference_steps: steps } : {}), enable_safety_checker: true, output_format: 'jpeg' },
        outputMap: falImages, pricing: price('megapixel', usd), commercialUse: 'permitted', licenceNote: licence,
        docUrl: `https://fal.ai/models/${endpoint}`,
    };
}

const replicateFlux = ({ id, family, name, model, usd, tier, description, withCount, steps, commercialUse, licenceNote, sort }) => ({
    id, family, provider: 'replicate', providerModelId: model, name, tier, description, media: 'image', task: 'text_to_image', sort,
    params: [prompt(), aspect, ...(withCount ? [numImages] : []), seedParam],
    inputMap: { prompt: '$prompt', aspect_ratio: '$aspect_ratio', ...(withCount ? { num_outputs: '$num_images' } : { safety_tolerance: 2 }), ...(steps ? { num_inference_steps: steps } : {}), seed: '$seed' },
    outputMap: replicateImages, pricing: price('image', usd), commercialUse, licenceNote,
    docUrl: `https://replicate.com/${model}`,
});

const runwareFlux = ({ id, family, name, air, usd, basis, tier, description, steps, sort }) => ({
    id, family, provider: 'runware', providerModelId: air, name, tier, description, media: 'image', task: 'text_to_image', sort,
    params: [prompt(), aspect, numImages, seedParam],
    inputMap: { taskType: 'imageInference', positivePrompt: '$prompt', width: '$width', height: '$height', numberResults: '$num_images', seed: '$seed', ...(steps ? { steps } : {}), outputFormat: 'JPG', safety: { checkContent: true } },
    outputMap: runwareImages, constraints: { sizeTable: 'mp64' }, pricing: price('image', usd), priceBasis: basis,
    commercialUse: 'unverified', licenceNote: 'Runware terms: commercial use depends on the model licence, which has not been reviewed.',
    docUrl: 'https://runware.ai/docs',
});

const MODELS = [
    falFlux({ id: 'flux-schnell', name: 'FLUX.1 schnell', endpoint: 'fal-ai/flux/schnell', usd: 3000, tier: 'fast', sort: 10, description: 'Fast drafts. Good for exploring an idea before spending on a sharper model.' }),
    falFlux({ id: 'flux-dev', name: 'FLUX.1 dev', endpoint: 'fal-ai/flux/dev', usd: 25000, steps: 28, tier: 'quality', sort: 11, description: 'Detailed, prompt-faithful images with strong composition.' }),
    {
        ...falFlux({ id: 'flux-pro-1.1', name: 'FLUX1.1 pro', endpoint: 'fal-ai/flux-pro/v1.1', usd: 40000, tier: 'premium', sort: 12, description: 'The sharpest FLUX model: photoreal detail and accurate text in images.', licence: 'fal.ai: "Commercial usage rights included".' }),
        inputMap: { prompt: '$prompt', image_size: '$size', num_images: '$num_images', seed: '$seed', output_format: 'jpeg', safety_tolerance: '2' },
    },
    {
        id: 'flux-dev-i2i', family: 'flux-dev-i2i', provider: 'fal', providerModelId: 'fal-ai/flux/dev/image-to-image', name: 'FLUX.1 dev, image to image', tier: 'quality', sort: 13,
        description: 'Restyle or rework an existing picture while keeping its layout.', media: 'image', task: 'image_to_image',
        params: [sourceImage(), prompt(), { name: 'strength', type: 'number', min: 0.05, max: 1, default: 0.85, step: 0.05, label: 'How much to change' }, numImages, seedParam],
        inputMap: { image_url: '$media.image', prompt: '$prompt', strength: '$strength', num_images: '$num_images', seed: '$seed', enable_safety_checker: true, output_format: 'jpeg' },
        outputMap: falImages, constraints: { requiresDimensions: ['image'] }, pricing: price('megapixel', 30000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL,
        docUrl: 'https://fal.ai/models/fal-ai/flux/dev/image-to-image',
    },
    {
        id: 'flux-pro-fill', family: 'flux-pro-fill', provider: 'fal', providerModelId: 'fal-ai/flux-pro/v1/fill', name: 'FLUX.1 pro fill', tier: 'premium', sort: 14,
        description: 'Repaint a masked area of an image from a prompt.', media: 'image', task: 'inpaint',
        params: [sourceImage(), sourceImage('Mask (white = repaint)', 'mask'), prompt(), numImages, seedParam],
        inputMap: { image_url: '$media.image', mask_url: '$media.mask', prompt: '$prompt', num_images: '$num_images', seed: '$seed', output_format: 'jpeg', safety_tolerance: '2' },
        outputMap: falImages, constraints: { requiresDimensions: ['image'] }, pricing: price('megapixel', 50000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL,
        docUrl: 'https://fal.ai/models/fal-ai/flux-pro/v1/fill',
    },
    {
        id: 'clarity-upscaler', family: 'clarity-upscaler', provider: 'fal', providerModelId: 'fal-ai/clarity-upscaler', name: 'Clarity upscaler', tier: 'tool', sort: 15,
        description: 'Enlarge an image up to 4x and recover fine detail.', media: 'image', task: 'upscale',
        params: [sourceImage(), { name: 'upscale_factor', type: 'enum', values: ['2', '3', '4'], default: '2', label: 'Scale' }],
        inputMap: { image_url: '$media.image', upscale_factor: '$int:upscale_factor', enable_safety_checker: true },
        outputMap: falImage, constraints: { requiresDimensions: ['image'], maxInputMegapixels: 4 }, pricing: price('megapixel', 30000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL,
        docUrl: 'https://fal.ai/models/fal-ai/clarity-upscaler',
    },
    {
        id: 'birefnet', family: 'birefnet', provider: 'fal', providerModelId: 'fal-ai/birefnet', name: 'BiRefNet background removal', tier: 'tool', sort: 16,
        description: 'Cut the subject out onto a transparent background.', media: 'image', task: 'remove_background',
        params: [sourceImage()],
        inputMap: { image_url: '$media.image', model: 'General Use (Light)', output_format: 'png', refine_foreground: true },
        // fal publishes "$0 per compute second", which is not a price.
        outputMap: falImage, pricing: null, commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial use permitted".', docUrl: 'https://fal.ai/models/fal-ai/birefnet',
    },
    {
        id: 'hailuo-02-t2v', family: 'hailuo-02-t2v', provider: 'fal', providerModelId: 'fal-ai/minimax/hailuo-02/standard/text-to-video', name: 'Hailuo 02', tier: 'quality', sort: 20,
        description: 'Text to video with natural motion. 768p, 6 or 10 seconds.', media: 'video', task: 'text_to_video', typicalSeconds: 240,
        params: [prompt(), duration(['6', '10'])],
        inputMap: { prompt: '$prompt', duration: '$duration', prompt_optimizer: true, enable_safety_checker: true },
        outputMap: falVideo, pricing: price('second', 45000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL, docUrl: 'https://fal.ai/models/fal-ai/minimax/hailuo-02/standard/text-to-video',
    },
    {
        id: 'hailuo-02-i2v', family: 'hailuo-02-i2v', provider: 'fal', providerModelId: 'fal-ai/minimax/hailuo-02/standard/image-to-video', name: 'Hailuo 02, image to video', tier: 'quality', sort: 21,
        description: 'Animate a still image. 768p, 6 or 10 seconds.', media: 'video', task: 'image_to_video', typicalSeconds: 240,
        params: [sourceImage('Start frame'), prompt(), duration(['6', '10'])],
        inputMap: { image_url: '$media.image', prompt: '$prompt', duration: '$duration', resolution: '768P', prompt_optimizer: true, enable_safety_checker: true },
        outputMap: falVideo, pricing: price('second', 45000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL, docUrl: 'https://fal.ai/models/fal-ai/minimax/hailuo-02/standard/image-to-video',
    },
    {
        id: 'kling-3-t2v', family: 'kling-3-t2v', provider: 'fal', providerModelId: 'fal-ai/kling-video/v3/standard/text-to-video', name: 'Kling 3.0 Standard', tier: 'premium', sort: 22,
        description: 'Cinematic text to video, 5 or 10 seconds, with optional generated sound.', media: 'video', task: 'text_to_video', typicalSeconds: 300,
        params: [prompt(2500), duration(['5', '10']), { name: 'aspect_ratio', type: 'enum', values: ['16:9', '9:16', '1:1'], default: '16:9', label: 'Aspect ratio' },
            { name: 'generate_audio', type: 'bool', default: false, label: 'Generate sound' }, { name: 'negative_prompt', type: 'text', max: 2500, label: 'Avoid', advanced: true }],
        inputMap: { prompt: '$prompt', duration: '$duration', aspect_ratio: '$aspect_ratio', generate_audio: '$generate_audio', negative_prompt: '$negative_prompt', enable_safety_checker: true },
        // The model page says $0.084/s (audio off), the pricing page $0.14/s. Charge the higher.
        outputMap: falVideo, pricing: price('second', 140000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL, docUrl: 'https://fal.ai/models/fal-ai/kling-video/v3/standard/text-to-video',
    },
    {
        id: 'kling-3-i2v', family: 'kling-3-i2v', provider: 'fal', providerModelId: 'fal-ai/kling-video/v3/standard/image-to-video', name: 'Kling 3.0 Standard, image to video', tier: 'premium', sort: 23,
        description: 'Bring a still image to life with cinematic camera motion.', media: 'video', task: 'image_to_video', typicalSeconds: 300,
        params: [sourceImage('Start frame'), prompt(2500), duration(['5', '10']), { name: 'generate_audio', type: 'bool', default: false, label: 'Generate sound' }],
        inputMap: { start_image_url: '$media.image', prompt: '$prompt', duration: '$duration', generate_audio: '$generate_audio', enable_safety_checker: true },
        outputMap: falVideo, pricing: price('second', 140000), commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL, docUrl: 'https://fal.ai/models/fal-ai/kling-video/v3/standard/image-to-video',
    },
    {
        id: 'kokoro-en', family: 'kokoro-en', provider: 'fal', providerModelId: 'fal-ai/kokoro/american-english', name: 'Kokoro (American English)', tier: 'fast', sort: 30,
        description: 'Natural text to speech with 20 voices.', media: 'audio', task: 'text_to_speech',
        params: [prompt(5000, 'Script'), {
            name: 'voice', type: 'enum', default: 'af_heart', label: 'Voice',
            values: ['af_heart', 'af_alloy', 'af_aoede', 'af_bella', 'af_jessica', 'af_kore', 'af_nicole', 'af_nova', 'af_river', 'af_sarah', 'af_sky',
                'am_adam', 'am_echo', 'am_eric', 'am_fenrir', 'am_liam', 'am_michael', 'am_onyx', 'am_puck', 'am_santa'],
        }, { name: 'speed', type: 'number', min: 0.5, max: 2, default: 1, step: 0.1, label: 'Speed' }],
        inputMap: { prompt: '$prompt', voice: '$voice', speed: '$speed', enable_safety_checker: true },
        outputMap: falAudio('audio'), pricing: price('kchar', 20000), commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial use permitted".', docUrl: 'https://fal.ai/models/fal-ai/kokoro/american-english',
    },
    {
        id: 'stable-audio', family: 'stable-audio', provider: 'fal', providerModelId: 'fal-ai/stable-audio', name: 'Stable Audio Open', tier: 'tool', sort: 31,
        description: 'Sound effects and short ambient loops up to 47 seconds.', media: 'audio', task: 'sound_effect',
        params: [prompt(), { name: 'seconds_total', type: 'int', min: 1, max: 47, default: 10, label: 'Length (seconds)' }],
        inputMap: { prompt: '$prompt', seconds_total: '$seconds_total', enable_safety_checker: true },
        outputMap: falAudio('audio_file'), pricing: null, commercialUse: 'restricted',
        licenceNote: 'Stable Audio Open weights are under the Stability AI Community License; check revenue thresholds before enabling.', docUrl: 'https://fal.ai/models/fal-ai/stable-audio',
    },
    {
        id: 'whisper', family: 'whisper', provider: 'fal', providerModelId: 'fal-ai/whisper', name: 'Whisper transcription', tier: 'tool', sort: 32,
        description: 'Transcribe or translate speech from an audio file.', media: 'audio', task: 'transcribe',
        params: [{ name: 'audio', type: 'media', media: 'audio', required: true, label: 'Audio file' }, { name: 'task', type: 'enum', values: ['transcribe', 'translate'], default: 'transcribe', label: 'Task' }],
        inputMap: { audio_url: '$media.audio', task: '$task', chunk_level: 'segment' },
        outputMap: { kind: 'text', text: 'text' }, pricing: null, commercialUse: 'permitted', licenceNote: FAL_COMMERCIAL, docUrl: 'https://fal.ai/models/fal-ai/whisper',
    },
    {
        id: 'hunyuan3d-v2', family: 'hunyuan3d-v2', provider: 'fal', providerModelId: 'fal-ai/hunyuan3d/v2', name: 'Hunyuan3D 2', tier: 'quality', sort: 40,
        description: 'Turn one image into a 3D mesh (GLB). Optional textures.', media: '3d', task: 'image_to_3d', typicalSeconds: 90,
        params: [sourceImage(), { name: 'textured_mesh', type: 'bool', default: false, label: 'Textured (3x price)' }, seedParam],
        inputMap: { input_image_url: '$media.image', textured_mesh: '$textured_mesh', seed: '$seed', enable_safety_checker: true },
        outputMap: falMesh, pricing: price('request', 160000, { multipliers: [{ param: 'textured_mesh', equals: true, times: 3 }] }),
        commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial use permitted".', docUrl: 'https://fal.ai/models/fal-ai/hunyuan3d/v2',
    },
    {
        id: 'trellis', family: 'trellis', provider: 'fal', providerModelId: 'fal-ai/trellis', name: 'TRELLIS', tier: 'fast', sort: 41,
        description: 'Fast image to 3D with baked textures.', media: '3d', task: 'image_to_3d',
        params: [sourceImage(), seedParam],
        inputMap: { image_url: '$media.image', seed: '$seed', enable_safety_checker: true },
        outputMap: falMesh, pricing: price('request', 20000), commercialUse: 'unverified', licenceNote: 'Upstream licence (microsoft/TRELLIS) not yet reviewed.',
        enabled: false, docUrl: 'https://fal.ai/models/fal-ai/trellis',
    },

    // ---- Replicate ---------------------------------------------------------------------------
    replicateFlux({ id: 'flux-schnell-replicate', family: 'flux-schnell', name: 'FLUX.1 schnell', model: 'black-forest-labs/flux-schnell', usd: 3000, tier: 'fast', withCount: true, sort: 50,
        description: 'Fast drafts. Good for exploring an idea before spending on a sharper model.', commercialUse: 'permitted', licenceNote: 'Replicate model page: Apache-2.0, commercial purposes allowed.' }),
    replicateFlux({ id: 'flux-dev-replicate', family: 'flux-dev', name: 'FLUX.1 dev', model: 'black-forest-labs/flux-dev', usd: 25000, tier: 'quality', withCount: true, steps: 28, sort: 51,
        description: 'Detailed, prompt-faithful images with strong composition.', commercialUse: 'permitted', licenceNote: 'Replicate: images generated on Replicate with FLUX.1 may be used commercially.' }),
    replicateFlux({ id: 'flux-pro-1.1-replicate', family: 'flux-pro-1.1', name: 'FLUX1.1 pro', model: 'black-forest-labs/flux-1.1-pro', usd: 40000, tier: 'premium', withCount: false, sort: 52,
        description: 'The sharpest FLUX model: photoreal detail and accurate text in images.', commercialUse: 'unverified', licenceNote: 'Subject to the Black Forest Labs API agreement, not yet reviewed.' }),

    // ---- Runware -----------------------------------------------------------------------------
    runwareFlux({ id: 'flux-schnell-runware', family: 'flux-schnell', name: 'FLUX.1 schnell', air: 'runware:100@1', usd: 2000, basis: 'published_example', tier: 'fast', steps: 4, sort: 60,
        description: 'Fast drafts. Good for exploring an idea before spending on a sharper model.' }),
    runwareFlux({ id: 'flux-dev-runware', family: 'flux-dev', name: 'FLUX.1 dev', air: 'runware:101@1', usd: 7280, basis: 'published_example', tier: 'quality', steps: 28, sort: 61,
        description: 'Detailed, prompt-faithful images with strong composition.' }),
    runwareFlux({ id: 'flux-pro-1.1-runware', family: 'flux-pro-1.1', name: 'FLUX1.1 pro', air: 'bfl:2@1', usd: 40000, basis: 'listed', tier: 'premium', sort: 62,
        description: 'The sharpest FLUX model: photoreal detail and accurate text in images.' }),
    {
        id: 'birefnet-runware', family: 'birefnet', provider: 'runware', providerModelId: 'runware:112@5', name: 'BiRefNet background removal', tier: 'tool', sort: 63,
        description: 'Cut the subject out onto a transparent background.', media: 'image', task: 'remove_background',
        params: [sourceImage()],
        inputMap: { taskType: 'removeBackground', inputs: { image: '$media.image' }, outputFormat: 'PNG' },
        outputMap: runwareImages, pricing: price('request', 600), priceBasis: 'published_example',
        commercialUse: 'unverified', licenceNote: 'Model licence not yet reviewed.', docUrl: 'https://runware.ai/docs/models/birefnet-general/schema.json',
    },
    {
        id: 'real-esrgan-runware', family: 'real-esrgan', provider: 'runware', providerModelId: 'runware:504@1', name: 'Real-ESRGAN upscaler', tier: 'tool', sort: 64,
        description: 'Fast, faithful 2x or 4x enlargement.', media: 'image', task: 'upscale',
        params: [sourceImage(), { name: 'upscale_factor', type: 'enum', values: ['2', '4'], default: '2', label: 'Scale' }],
        inputMap: { taskType: 'upscale', inputs: { image: '$media.image' }, upscaleFactor: '$int:upscale_factor' },
        outputMap: runwareImages, constraints: { requiresDimensions: ['image'], maxInputMegapixels: 4 },
        pricing: price('request', 600, { byParam: { param: 'upscale_factor', values: { 2: 600, 4: 1300 } } }), priceBasis: 'published_example',
        commercialUse: 'unverified', licenceNote: 'Model licence not yet reviewed.', docUrl: 'https://runware.ai/docs/models/real-esrgan/schema.json',
    },
];

// ---- providers added 2026-11-30 -----------------------------------------------------------
// Read from each company's documentation that day. A model with no pricing is one whose provider
// publishes no price per image, clip or second; staff set a credit price after a test run. All are
// switched off until then, and none has had its licence reviewed.
const OUTPUT_KIND = { image: 'image', video: 'video', audio: 'audio', '3d': 'model3d', text: 'text' };
const added = ({ id, provider, model, name, description, media, task, tier = 'quality', params, inputMap, outputMap, pricing = null, basis, constraints, typicalSeconds, family = id, sort, company, docUrl }) => ({
    id, family, provider, providerModelId: model, name, description, media, task, tier, params, inputMap,
    outputMap: outputMap || { kind: task === 'transcribe' ? 'text' : OUTPUT_KIND[media] },
    constraints, pricing, priceBasis: basis, typicalSeconds, commercialUse: 'unverified', licenceNote: `${company} terms not yet reviewed.`,
    enabled: false, checkedAt: '2026-11-30', sort, docUrl,
});
const choice = (name, values, label, labels) => ({ name, type: 'enum', values, default: values[0], label, ...(labels ? { labels } : {}) });
const audioFile = { name: 'audio', type: 'media', media: 'audio', required: true, label: 'Audio file' };
const seconds = (min, max, def) => ({ name: 'duration', type: 'int', min, max, default: def, label: 'Length (seconds)' });
const byValue = (unit, param, values) => price(unit, Object.values(values)[0], { byParam: { param, values } });

const openaiImage = (id, model, name, description, sort) => added({
    id, provider: 'openai', company: 'OpenAI', model, name, description, media: 'image', task: 'text_to_image', sort, docUrl: 'https://developers.openai.com/api/reference/resources/images/methods/generate',
    params: [prompt(4000), choice('image_size', ['1024x1024', '1536x1024', '1024x1536'], 'Size'), choice('quality', ['medium', 'low', 'high'], 'Quality'), numImages],
    inputMap: { prompt: '$prompt', size: '$image_size', quality: '$quality', n: '$num_images', output_format: 'jpeg' },
});

const bananaImage = [choice('aspect_ratio', ['1:1', '5:4', '16:9', '21:9'], 'Aspect ratio'), choice('image_size', ['1K', '2K', '4K'], 'Resolution')];
const bananaPrice = byValue('image', 'image_size', { '1K': 33600, '2K': 50400, '4K': 113000 });
const GEMINI_VOICES = ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'];
const omni = (id, task, name, description, withImage, sort) => added({
    id, provider: 'google', company: 'Google', model: 'gemini-omni-1.2-flash', name, description, media: 'video', task, sort, typicalSeconds: 120, docUrl: 'https://ai.google.dev/gemini-api/docs/omni',
    params: [...(withImage ? [sourceImage('Start image')] : []), prompt(), choice('aspect_ratio', ['16:9', '9:16'], 'Aspect ratio'), choice('resolution', ['720p', '1080p'], 'Resolution'), choice('duration', ['5', '10'], 'Length (seconds)')],
    inputMap: { ...(withImage ? { image: '$media.image' } : {}), prompt: '$prompt', aspect_ratio: '$aspect_ratio', resolution: '$resolution', duration: '$duration' },
});

const runwayVideo = (id, task, model, name, description, usd, withImage, sort) => added({
    id, provider: 'runway', company: 'Runway', model, name, description, media: 'video', task, sort, typicalSeconds: 120, docUrl: 'https://docs.dev.runwayml.com/api/',
    params: [...(withImage ? [sourceImage('Start frame')] : []), prompt(1000), choice('ratio', ['1280:720', '720:1280'], 'Frame'), choice('duration', ['5', '10'], 'Length (seconds)'), seedParam],
    inputMap: { ...(withImage ? { promptImage: '$media.image' } : {}), promptText: '$prompt', ratio: '$ratio', duration: '$int:duration', seed: '$seed' },
    outputMap: { kind: 'video', list: 'output' }, pricing: price('second', usd),
});

const STABILITY_ASPECTS = ['1:1', '16:9', '9:16', '3:2', '2:3', '4:5', '5:4', '21:9', '9:21'];
const stability = (spec) => added({ provider: 'stability', company: 'Stability AI', docUrl: 'https://docs.stability.ai', ...spec });
const stabilityImage = (id, path, name, description, usd, tier, sort) => stability({
    id, model: path, name, description, media: 'image', task: 'text_to_image', tier, sort, pricing: price('image', usd),
    params: [prompt(10000), choice('aspect_ratio', STABILITY_ASPECTS, 'Aspect ratio'), seedParam],
    inputMap: { prompt: '$prompt', aspect_ratio: '$aspect_ratio', seed: '$seed', output_format: 'jpeg' },
});

const bfl = (spec) => added({ provider: 'bfl', company: 'Black Forest Labs', media: 'image', docUrl: 'https://docs.bfl.ai', outputMap: { kind: 'image', list: 'result.sample' }, ...spec });

const eleven = (spec) => added({ provider: 'elevenlabs', company: 'ElevenLabs', media: 'audio', docUrl: 'https://elevenlabs.io/docs/api-reference', ...spec });
// Only the voice shown in ElevenLabs' documentation. Add more voice ids from the account in Admin -> Models.
const elevenVoice = choice('voice', ['JBFqnCBsd6RMkjVDRZzb'], 'Voice', { JBFqnCBsd6RMkjVDRZzb: 'George' });
const elevenSpeech = (id, model, name, description, usd, tier, sort) => eleven({
    id, model: `tts#${model}`, name, description, task: 'text_to_speech', tier, sort, pricing: price('kchar', usd),
    params: [prompt(5000, 'Script'), elevenVoice], inputMap: { text: '$prompt', voice_id: '$voice' },
});

// maxOutputTokens bounds both the reply and the quote.
const textModel = ({ id, provider, company, model, name, description, tier, sort, inUsd, outUsd, docUrl }) => added({
    id, provider, company, model, name, description, media: 'text', task: 'text_generation', tier, sort, docUrl, basis: 'listed',
    params: [prompt(20000), { name: 'system', type: 'text', max: 6000, label: 'Instructions for the model', advanced: true }],
    inputMap: { prompt: '$prompt', system: '$system' }, constraints: { maxOutputTokens: 8000 },
    pricing: { unit: 'mtok', usdMicros: inUsd, outputUsdMicros: outUsd },
});

const ADDED = [
    // Meshy publishes credits per task but no dollar price per credit, so it is left unpriced.
    added({
        id: 'meshy-image-to-3d', provider: 'meshy', company: 'Meshy', model: 'meshy-7.1', name: 'Meshy 7.1', description: 'Turn one image into a textured 3D model (GLB).', media: '3d', task: 'image_to_3d', sort: 140, typicalSeconds: 180,
        params: [sourceImage(), { name: 'should_texture', type: 'bool', default: true, label: 'Textured' }], inputMap: { image_url: '$media.image', should_texture: '$should_texture' },
        outputMap: { kind: 'model3d', list: 'model_urls.glb' }, docUrl: 'https://docs.meshy.ai/en/api/image-to-3d',
    }),
    added({
        id: 'deepgram-nova', provider: 'deepgram', company: 'Deepgram', model: 'stt#nova-3', name: 'Deepgram Nova-3', description: 'Turn speech into text, with punctuation.', media: 'audio', task: 'transcribe', tier: 'tool', sort: 141,
        params: [audioFile], inputMap: { audio: '$media.audio' }, docUrl: 'https://developers.deepgram.com/docs/pre-recorded-audio',
    }),
    added({
        id: 'deepgram-aura', provider: 'deepgram', company: 'Deepgram', model: 'tts#aura-2', name: 'Deepgram Aura-2', description: 'Quick English text to speech.', media: 'audio', task: 'text_to_speech', tier: 'fast', sort: 142,
        // Only the voice shown in Deepgram's documentation. Add others from the account in Admin -> Models.
        params: [prompt(2000, 'Script'), choice('voice', ['aura-2-thalia-en'], 'Voice', { 'aura-2-thalia-en': 'Thalia' })], inputMap: { text: '$prompt', voice: '$voice' },
        pricing: price('kchar', 30000), basis: 'listed', docUrl: 'https://developers.deepgram.com/docs/text-to-speech',
    }),

    textModel({ id: 'claude-opus-5.5', provider: 'anthropic', company: 'Anthropic', model: 'claude-opus-5-5', name: 'Claude Opus 5.5', description: 'Writing, captions and translation of the highest quality.', tier: 'premium', sort: 130, inUsd: 4_000_000, outUsd: 20_000_000, docUrl: 'https://platform.claude.com/docs' }),
    textModel({ id: 'gpt-sol', provider: 'openai', company: 'OpenAI', model: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', description: 'Strong general writing.', tier: 'quality', sort: 131, inUsd: 2_000_000, outUsd: 10_000_000, docUrl: 'https://developers.openai.com/api/docs/guides/text' }),
    textModel({ id: 'gpt-luna', provider: 'openai', company: 'OpenAI', model: 'gpt-6-luna', name: 'GPT-6 Luna', description: 'Quick, low-cost captions and hashtags.', tier: 'fast', sort: 132, inUsd: 100_000, outUsd: 500_000, docUrl: 'https://developers.openai.com/api/docs/guides/text' }),
    // Google has announced this rises to $1.50 / $7.50 on 1 January 2027.
    textModel({ id: 'gemini-flash', provider: 'google', company: 'Google', model: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: 'Fast general writing and translation.', tier: 'quality', sort: 133, inUsd: 750_000, outUsd: 3_750_000, docUrl: 'https://ai.google.dev/gemini-api/docs/text-generation' }),
    textModel({ id: 'gemini-flash-lite', provider: 'google', company: 'Google', model: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', description: 'The lowest-cost Google writing model.', tier: 'fast', sort: 134, inUsd: 250_000, outUsd: 1_500_000, docUrl: 'https://ai.google.dev/gemini-api/docs/text-generation' }),

    openaiImage('gpt-image-flare', 'gpt-image-2.6-flare', 'GPT Image 2.6 Flare', 'OpenAI image generation, strong at following instructions.', 70),
    openaiImage('gpt-image-sunburst', 'gpt-image-2.6-sunburst', 'GPT Image 2.6 Sunburst', 'OpenAI image generation with more detail.', 71),
    added({
        id: 'gpt-image-edit', provider: 'openai', company: 'OpenAI', model: 'gpt-image-2.6-sunburst', name: 'GPT Image editing', description: 'Change an existing picture by describing the change.', media: 'image', task: 'image_to_image', sort: 72,
        params: [sourceImage(), prompt(4000)], inputMap: { image: '$media.image', prompt: '$prompt', output_format: 'jpeg' }, docUrl: 'https://developers.openai.com/api/reference/resources/images/methods/edit',
    }),
    added({
        id: 'gpt-transcribe', provider: 'openai', company: 'OpenAI', model: 'gpt-transcribe', name: 'GPT Transcribe', description: 'Turn speech into text. Files up to 25 MB.', media: 'audio', task: 'transcribe', tier: 'tool', sort: 73,
        params: [audioFile], inputMap: { audio: '$media.audio' }, docUrl: 'https://developers.openai.com/api/docs/guides/speech-to-text',
    }),

    added({
        id: 'nano-banana', provider: 'google', company: 'Google', model: 'gemini-nano-banana-2.1', name: 'Nano Banana 2.1', description: 'Google image generation.', media: 'image', task: 'text_to_image', sort: 80,
        params: [prompt(4000), ...bananaImage], inputMap: { prompt: '$prompt', aspect_ratio: '$aspect_ratio', image_size: '$image_size' }, pricing: bananaPrice, basis: 'published_example', docUrl: 'https://ai.google.dev/gemini-api/docs/image-generation',
    }),
    added({
        id: 'nano-banana-edit', provider: 'google', company: 'Google', model: 'gemini-nano-banana-2.1', name: 'Nano Banana 2.1 editing', description: 'Change an existing picture by describing the change.', media: 'image', task: 'image_to_image', sort: 81,
        params: [sourceImage(), prompt(4000), ...bananaImage], inputMap: { image: '$media.image', prompt: '$prompt', aspect_ratio: '$aspect_ratio', image_size: '$image_size' }, pricing: bananaPrice, basis: 'published_example', docUrl: 'https://ai.google.dev/gemini-api/docs/image-generation',
    }),
    omni('gemini-omni-video', 'text_to_video', 'Gemini Omni Flash', 'Google video from a description.', false, 82),
    omni('gemini-omni-animate', 'image_to_video', 'Gemini Omni Flash, image to video', 'Animate a still image.', true, 83),
    added({
        id: 'gemini-tts', provider: 'google', company: 'Google', model: 'gemini-3.8-flash-tts', name: 'Gemini speech', description: 'Text to speech with 30 voices.', media: 'audio', task: 'text_to_speech', sort: 84,
        params: [prompt(5000, 'Script'), choice('voice', GEMINI_VOICES, 'Voice')], inputMap: { prompt: '$prompt', voice: '$voice' }, docUrl: 'https://ai.google.dev/gemini-api/docs/speech-generation',
    }),

    runwayVideo('runway-gen45', 'text_to_video', 'gen4.5', 'Runway Gen-4.5', 'Cinematic video from a description.', 120000, false, 90),
    runwayVideo('runway-gen45-animate', 'image_to_video', 'gen4.5', 'Runway Gen-4.5, image to video', 'Animate a still image.', 120000, true, 91),
    runwayVideo('runway-gen4-turbo', 'image_to_video', 'gen4_turbo', 'Runway Gen-4 Turbo', 'Quicker, cheaper animation of a still image.', 50000, true, 92),
    added({
        id: 'runway-gen4-image', provider: 'runway', company: 'Runway', model: 'gen4_image', name: 'Runway Gen-4 Image', description: 'Runway still images.', media: 'image', task: 'text_to_image', sort: 93,
        params: [prompt(1000), choice('ratio', ['1920:1080', '1280:720'], 'Frame')], inputMap: { promptText: '$prompt', ratio: '$ratio' },
        outputMap: { kind: 'image', list: 'output' }, pricing: byValue('image', 'ratio', { '1920:1080': 80000, '1280:720': 50000 }), docUrl: 'https://docs.dev.runwayml.com/api/',
    }),

    stabilityImage('stable-image-core', 'stable-image/generate/core', 'Stable Image Core', 'Quick, inexpensive images.', 30000, 'fast', 100),
    stabilityImage('stable-image-ultra', 'stable-image/generate/ultra', 'Stable Image Ultra', 'Stability\'s most detailed images.', 80000, 'premium', 101),
    stabilityImage('sd35-large', 'stable-image/generate/sd3#sd3.5-large', 'Stable Diffusion 3.5 Large', 'Detailed images from Stable Diffusion 3.5.', 65000, 'quality', 102),
    stability({
        id: 'stability-inpaint', model: 'stable-image/edit/inpaint', name: 'Stability inpaint', description: 'Repaint a masked area of an image.', media: 'image', task: 'inpaint', sort: 103, pricing: price('request', 50000),
        params: [sourceImage(), sourceImage('Mask (white = repaint)', 'mask'), prompt(4000)], inputMap: { image: '$media.image', mask: '$media.mask', prompt: '$prompt', output_format: 'jpeg' },
    }),
    stability({
        id: 'stability-remove-background', model: 'stable-image/edit/remove-background', name: 'Stability background removal', description: 'Cut the subject out onto a transparent background.', media: 'image', task: 'remove_background', tier: 'tool', sort: 104, pricing: price('request', 50000),
        params: [sourceImage()], inputMap: { image: '$media.image', output_format: 'png' },
    }),
    stability({
        id: 'stability-upscale-fast', model: 'stable-image/upscale/fast', name: 'Stability fast upscaler', description: 'Four times larger. For images up to about 1 megapixel.', media: 'image', task: 'upscale', tier: 'tool', sort: 105, pricing: price('request', 20000),
        params: [sourceImage()], inputMap: { image: '$media.image', output_format: 'png' }, constraints: { requiresDimensions: ['image'], maxInputMegapixels: 1 },
    }),
    stability({
        id: 'stable-audio-25', model: 'audio/stable-audio-2/text-to-audio#stable-audio-2.5', name: 'Stable Audio 2.5', description: 'Music and sound from a description, up to 190 seconds.', media: 'audio', task: 'music', sort: 106, pricing: price('request', 80000),
        params: [prompt(), seconds(1, 190, 30)], inputMap: { prompt: '$prompt', duration: '$duration', output_format: 'mp3' },
    }),
    stability({
        id: 'stable-fast-3d', model: '3d/stable-fast-3d', name: 'Stable Fast 3D', description: 'Turn one image into a 3D mesh (GLB).', media: '3d', task: 'image_to_3d', tier: 'fast', sort: 107, pricing: price('request', 100000),
        params: [sourceImage()], inputMap: { image: '$media.image' },
    }),

    bfl({
        id: 'flux-2-pro-bfl', model: 'flux-2-pro', name: 'FLUX.2 pro', description: 'Black Forest Labs\' FLUX.2.', task: 'text_to_image', tier: 'premium', sort: 110, pricing: price('megapixel', 30000), basis: 'published_example',
        params: [prompt(4000), aspect, quality, seedParam], inputMap: { prompt: '$prompt', width: '$width', height: '$height', seed: '$seed', safety_tolerance: 2, output_format: 'jpeg' },
    }),
    bfl({
        id: 'flux-2-pro-edit-bfl', model: 'flux-2-pro', name: 'FLUX.2 pro editing', description: 'Change an existing picture by describing the change.', task: 'image_to_image', tier: 'premium', sort: 111, pricing: price('megapixel', 30000), basis: 'published_example',
        params: [sourceImage(), prompt(4000), seedParam], inputMap: { input_image: '$media.image', prompt: '$prompt', seed: '$seed', safety_tolerance: 2, output_format: 'jpeg' }, constraints: { requiresDimensions: ['image'] },
    }),
    bfl({
        id: 'flux-3-image-bfl', model: 'flux-3-image', name: 'FLUX 3 Image', description: 'The newest FLUX image model.', task: 'text_to_image', tier: 'premium', sort: 112, pricing: byValue('image', 'resolution', { '1k': 48000, '2k': 100000 }), basis: 'published_example',
        params: [prompt(4000), choice('aspect_ratio', ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'], 'Aspect ratio'), choice('resolution', ['1k', '2k'], 'Resolution')],
        inputMap: { prompt: '$prompt', aspect_ratio: '$aspect_ratio', resolution: '$resolution', safety_tolerance: 2 },
    }),

    elevenSpeech('eleven-multilingual', 'eleven_multilingual_v2', 'ElevenLabs Multilingual', 'Natural speech in many languages.', 80000, 'premium', 120),
    elevenSpeech('eleven-flash', 'eleven_flash_v2_5', 'ElevenLabs Flash', 'Quicker, cheaper speech.', 40000, 'fast', 121),
    eleven({
        id: 'eleven-sound', model: 'sound#eleven_text_to_sound_v3', name: 'ElevenLabs sound effects', description: 'A sound effect from a description.', task: 'sound_effect', tier: 'tool', sort: 122, pricing: price('second', 2000),
        params: [prompt(), seconds(1, 30, 5)], inputMap: { text: '$prompt', duration_seconds: '$duration' },
    }),
    eleven({
        id: 'eleven-music', model: 'music#music_v2_5', name: 'ElevenLabs music', description: 'Music from a description.', task: 'music', sort: 123, pricing: price('second', 2500),
        params: [prompt(), seconds(3, 300, 30)], inputMap: { prompt: '$prompt', seconds: '$duration' },
    }),
    eleven({
        id: 'eleven-scribe', model: 'stt#scribe_v2', name: 'ElevenLabs Scribe', description: 'Turn speech into text.', task: 'transcribe', tier: 'tool', sort: 124,
        params: [audioFile], inputMap: { audio: '$media.audio' },
    }),
];
MODELS.push(...ADDED);

async function apply(q, schema) {
    const { rows: old } = await q.query(`SELECT model_id, enabled, credits_override FROM ${schema}.model_settings`);
    const overrides = new Map(old.map((r) => [r.model_id, r]));
    let inserted = 0;
    for (const m of MODELS) {
        const o = overrides.get(m.id);
        const basis = m.priceBasis || (m.pricing ? 'listed' : 'none');
        const enabled = o?.enabled ?? (m.enabled !== false && Boolean(m.pricing));
        const { rowCount } = await q.query(
            `INSERT INTO ${schema}.models (id, family, provider_id, provider_model_id, name, description, media, task, tier, params, input_map, output_map,
                constraints, pricing, price_basis, price_checked_at, credits_override, commercial_use, licence_note, doc_url, typical_seconds, enabled, sort)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
             ON CONFLICT (id) DO NOTHING`,
            [m.id, m.family, m.provider, m.providerModelId, m.name, m.description, m.media, m.task, m.tier, JSON.stringify(m.params), JSON.stringify(m.inputMap),
                JSON.stringify(m.outputMap), JSON.stringify(m.constraints || {}), m.pricing ? JSON.stringify(m.pricing) : null, basis,
                m.pricing ? m.checkedAt || '2026-11-29' : null, o?.credits_override ?? null, m.commercialUse, m.licenceNote, m.docUrl, m.typicalSeconds || null, enabled, m.sort],
        );
        if (rowCount) {
            inserted += 1;
            await q.query(`INSERT INTO ${schema}.model_price_history (model_id, pricing, basis, source) VALUES ($1, $2, $3, 'initial registry')`,
                [m.id, m.pricing ? JSON.stringify(m.pricing) : null, basis]);
        }
    }
    return inserted;
}

module.exports = { MODELS, apply };
