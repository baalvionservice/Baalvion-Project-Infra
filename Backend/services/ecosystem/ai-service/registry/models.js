'use strict';
// The model registry. Provider endpoint ids, accepted parameters, prices and licence notes
// live here and nowhere else; the rest of the service and the web app address models by
// the registry id.
//
// Prices and parameter names were read from fal.ai's model pages, OpenAPI schemas and
// llms.txt on 2026-11-29. `pricing: null` means fal publishes no usable figure, so the model
// stays off until an admin sets a credit price (model_settings.credits_override).

const MP = 1_000_000;

// Sizes kept just under a whole megapixel: fal rounds billing up per megapixel, so 1024x1024
// (1.05 MP) would be charged as 2.
const SIZES = {
    standard: {
        '1:1': [992, 992], '4:3': [1152, 864], '3:4': [864, 1152], '3:2': [1216, 816],
        '2:3': [816, 1216], '16:9': [1328, 752], '9:16': [752, 1328], '21:9': [1520, 656],
    },
    hd: {
        '1:1': [1408, 1408], '4:3': [1632, 1216], '3:4': [1216, 1632], '3:2': [1728, 1152],
        '2:3': [1152, 1728], '16:9': [1872, 1056], '9:16': [1056, 1872], '21:9': [2144, 928],
    },
};
const ASPECTS = Object.keys(SIZES.standard);

const dims = (p) => SIZES[p.quality || 'standard'][p.aspect_ratio || '1:1'];
const billedMegapixels = (w, h) => Math.ceil((w * h) / MP);

const imageOut = (result) => (result.images || []).map((img) => ({
    kind: 'image', url: img.url, contentType: img.content_type, width: img.width, height: img.height,
}));
const singleImageOut = (result) => (result.image ? [{
    kind: 'image', url: result.image.url, contentType: result.image.content_type,
    width: result.image.width, height: result.image.height,
}] : []);
const videoOut = (result) => (result.video ? [{ kind: 'video', url: result.video.url, contentType: result.video.content_type || 'video/mp4' }] : []);
const audioOut = (key) => (result) => (result[key] ? [{ kind: 'audio', url: result[key].url, contentType: result[key].content_type }] : []);
const meshOut = (result) => (result.model_mesh ? [{ kind: 'model3d', url: result.model_mesh.url, contentType: result.model_mesh.content_type || 'model/gltf-binary' }] : []);

const prompt = { name: 'prompt', type: 'text', required: true, min: 1, max: 2000, label: 'Prompt' };
const seed = { name: 'seed', type: 'int', min: 0, max: 2_147_483_647, label: 'Seed', advanced: true };
const aspect = { name: 'aspect_ratio', type: 'enum', values: ASPECTS, default: '1:1', label: 'Aspect ratio' };
const quality = { name: 'quality', type: 'enum', values: ['standard', 'hd'], default: 'standard', label: 'Resolution', labels: { standard: '1 MP', hd: '2 MP' } };
const numImages = { name: 'num_images', type: 'int', min: 1, max: 4, default: 1, label: 'Images' };
const sourceImage = (name = 'image', label = 'Source image') => ({ name, type: 'media', media: 'image', required: true, label });

function fluxText({ id, name, endpoint, perMp, steps, description, tier }) {
    return {
        id, name, description, tier,
        provider: 'fal', endpoint, category: 'image', task: 'text_to_image',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [prompt, aspect, quality, numImages, seed],
        pricing: { unit: 'megapixel', usdMicros: perMp },
        toProvider(p) {
            const [width, height] = dims(p);
            return {
                prompt: p.prompt, image_size: { width, height }, num_images: p.num_images,
                ...(steps ? { num_inference_steps: steps } : {}),
                ...(p.seed !== undefined ? { seed: p.seed } : {}),
                enable_safety_checker: true, output_format: 'jpeg',
            };
        },
        estimate(p) {
            const [w, h] = dims(p);
            return billedMegapixels(w, h) * p.num_images * perMp;
        },
        actual(p, outputs) {
            return outputs.reduce((sum, o) => sum + (o.width && o.height ? billedMegapixels(o.width, o.height) : billedMegapixels(...dims(p))) * perMp, 0);
        },
        parse: imageOut,
    };
}

const MODELS = [
    fluxText({
        id: 'flux-schnell', name: 'FLUX.1 schnell', endpoint: 'fal-ai/flux/schnell', perMp: 3000, tier: 'fast',
        description: 'Fast drafts. Good for exploring an idea before spending on a sharper model.',
    }),
    fluxText({
        id: 'flux-dev', name: 'FLUX.1 dev', endpoint: 'fal-ai/flux/dev', perMp: 25000, steps: 28, tier: 'quality',
        description: 'Detailed, prompt-faithful images with strong composition.',
    }),
    {
        id: 'flux-pro-1.1', name: 'FLUX1.1 pro', tier: 'premium',
        description: 'The sharpest FLUX model: photoreal detail and accurate text in images.',
        provider: 'fal', endpoint: 'fal-ai/flux-pro/v1.1', category: 'image', task: 'text_to_image',
        commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial usage rights included".',
        params: [prompt, aspect, quality, numImages, seed],
        pricing: { unit: 'megapixel', usdMicros: 40000 },
        toProvider(p) {
            const [width, height] = dims(p);
            return {
                prompt: p.prompt, image_size: { width, height }, num_images: p.num_images,
                ...(p.seed !== undefined ? { seed: p.seed } : {}),
                output_format: 'jpeg', safety_tolerance: '2',
            };
        },
        estimate(p) { return billedMegapixels(...dims(p)) * p.num_images * 40000; },
        actual(p, outputs) { return outputs.reduce((s, o) => s + billedMegapixels(o.width || dims(p)[0], o.height || dims(p)[1]) * 40000, 0); },
        parse: imageOut,
    },
    {
        id: 'flux-dev-i2i', name: 'FLUX.1 dev, image to image', tier: 'quality',
        description: 'Restyle or rework an existing picture while keeping its layout.',
        provider: 'fal', endpoint: 'fal-ai/flux/dev/image-to-image', category: 'image', task: 'image_to_image',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [sourceImage(), prompt,
            { name: 'strength', type: 'number', min: 0.05, max: 1, default: 0.85, step: 0.05, label: 'How much to change' },
            numImages, seed],
        pricing: { unit: 'megapixel', usdMicros: 30000 },
        toProvider(p, media) {
            return {
                image_url: media.image.url, prompt: p.prompt, strength: p.strength, num_images: p.num_images,
                ...(p.seed !== undefined ? { seed: p.seed } : {}), enable_safety_checker: true, output_format: 'jpeg',
            };
        },
        // Output keeps the source dimensions.
        estimate(p, media) { return billedMegapixels(media.image.width, media.image.height) * p.num_images * 30000; },
        actual(p, outputs, media) { return outputs.reduce((s, o) => s + billedMegapixels(o.width || media.image.width, o.height || media.image.height) * 30000, 0); },
        parse: imageOut,
        requiresDimensions: ['image'],
    },
    {
        id: 'flux-pro-fill', name: 'FLUX.1 pro fill', tier: 'premium',
        description: 'Repaint a masked area of an image from a prompt.',
        provider: 'fal', endpoint: 'fal-ai/flux-pro/v1/fill', category: 'image', task: 'inpaint',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [sourceImage(), { name: 'mask', type: 'media', media: 'image', required: true, label: 'Mask (white = repaint)' }, prompt, numImages, seed],
        pricing: { unit: 'megapixel', usdMicros: 50000 },
        toProvider(p, media) {
            return {
                image_url: media.image.url, mask_url: media.mask.url, prompt: p.prompt, num_images: p.num_images,
                ...(p.seed !== undefined ? { seed: p.seed } : {}), output_format: 'jpeg', safety_tolerance: '2',
            };
        },
        estimate(p, media) { return billedMegapixels(media.image.width, media.image.height) * p.num_images * 50000; },
        actual(p, outputs, media) { return outputs.reduce((s, o) => s + billedMegapixels(o.width || media.image.width, o.height || media.image.height) * 50000, 0); },
        parse: imageOut,
        requiresDimensions: ['image'],
    },
    {
        id: 'clarity-upscaler', name: 'Clarity upscaler', tier: 'tool',
        description: 'Enlarge an image up to 4x and recover fine detail.',
        provider: 'fal', endpoint: 'fal-ai/clarity-upscaler', category: 'image', task: 'upscale',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [sourceImage(), { name: 'upscale_factor', type: 'enum', values: ['2', '3', '4'], default: '2', label: 'Scale' }],
        pricing: { unit: 'megapixel', usdMicros: 30000 },
        toProvider(p, media) { return { image_url: media.image.url, upscale_factor: Number(p.upscale_factor), enable_safety_checker: true }; },
        estimate(p, media) {
            const f = Number(p.upscale_factor);
            return billedMegapixels(media.image.width * f, media.image.height * f) * 30000;
        },
        actual(p, outputs, media) {
            const o = outputs[0];
            const f = Number(p.upscale_factor);
            return billedMegapixels(o?.width || media.image.width * f, o?.height || media.image.height * f) * 30000;
        },
        parse: singleImageOut,
        requiresDimensions: ['image'],
        maxInputMegapixels: 4,
    },
    {
        id: 'birefnet', name: 'Background removal', tier: 'tool',
        description: 'Cut the subject out onto a transparent background.',
        provider: 'fal', endpoint: 'fal-ai/birefnet', category: 'image', task: 'remove_background',
        commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial use permitted".',
        params: [sourceImage()],
        // fal publishes "$0 per compute second", which is not a price.
        pricing: null,
        toProvider(p, media) { return { image_url: media.image.url, model: 'General Use (Light)', output_format: 'png', refine_foreground: true }; },
        estimate() { return null; },
        actual() { return null; },
        parse: singleImageOut,
    },
    {
        id: 'hailuo-02-t2v', name: 'Hailuo 02', tier: 'quality',
        description: 'Text to video with natural motion. 768p, 6 or 10 seconds.',
        provider: 'fal', endpoint: 'fal-ai/minimax/hailuo-02/standard/text-to-video', category: 'video', task: 'text_to_video',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [prompt, { name: 'duration', type: 'enum', values: ['6', '10'], default: '6', label: 'Length (seconds)' }],
        pricing: { unit: 'second', usdMicros: 45000 },
        toProvider(p) { return { prompt: p.prompt, duration: p.duration, prompt_optimizer: true, enable_safety_checker: true }; },
        estimate(p) { return Number(p.duration) * 45000; },
        actual(p) { return Number(p.duration) * 45000; },
        parse: videoOut,
        typicalSeconds: 240,
    },
    {
        id: 'hailuo-02-i2v', name: 'Hailuo 02, image to video', tier: 'quality',
        description: 'Animate a still image. 768p, 6 or 10 seconds.',
        provider: 'fal', endpoint: 'fal-ai/minimax/hailuo-02/standard/image-to-video', category: 'video', task: 'image_to_video',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [sourceImage('image', 'Start frame'), prompt, { name: 'duration', type: 'enum', values: ['6', '10'], default: '6', label: 'Length (seconds)' }],
        pricing: { unit: 'second', usdMicros: 45000 },
        toProvider(p, media) {
            return { image_url: media.image.url, prompt: p.prompt, duration: p.duration, resolution: '768P', prompt_optimizer: true, enable_safety_checker: true };
        },
        estimate(p) { return Number(p.duration) * 45000; },
        actual(p) { return Number(p.duration) * 45000; },
        parse: videoOut,
        typicalSeconds: 240,
    },
    {
        id: 'kling-3-t2v', name: 'Kling 3.0 Standard', tier: 'premium',
        description: 'Cinematic text to video, 3 to 15 seconds, with optional generated sound.',
        provider: 'fal', endpoint: 'fal-ai/kling-video/v3/standard/text-to-video', category: 'video', task: 'text_to_video',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [
            { ...prompt, max: 2500 },
            { name: 'duration', type: 'enum', values: ['5', '10'], default: '5', label: 'Length (seconds)' },
            { name: 'aspect_ratio', type: 'enum', values: ['16:9', '9:16', '1:1'], default: '16:9', label: 'Aspect ratio' },
            { name: 'generate_audio', type: 'bool', default: false, label: 'Generate sound' },
            { name: 'negative_prompt', type: 'text', max: 2500, label: 'Avoid', advanced: true },
        ],
        // The model page says $0.084/s (audio off) and $0.126/s (audio on); fal's pricing page
        // says $0.14/s. Until fal settles it, charge on the higher figure.
        pricing: { unit: 'second', usdMicros: 140000, note: 'conflicting published prices; higher figure used' },
        toProvider(p) {
            return {
                prompt: p.prompt, duration: p.duration, aspect_ratio: p.aspect_ratio, generate_audio: p.generate_audio,
                ...(p.negative_prompt ? { negative_prompt: p.negative_prompt } : {}), enable_safety_checker: true,
            };
        },
        estimate(p) { return Number(p.duration) * 140000; },
        actual(p) { return Number(p.duration) * 140000; },
        parse: videoOut,
        typicalSeconds: 300,
    },
    {
        id: 'kling-3-i2v', name: 'Kling 3.0 Standard, image to video', tier: 'premium',
        description: 'Bring a still image to life with cinematic camera motion.',
        provider: 'fal', endpoint: 'fal-ai/kling-video/v3/standard/image-to-video', category: 'video', task: 'image_to_video',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [
            sourceImage('image', 'Start frame'),
            { ...prompt, max: 2500 },
            { name: 'duration', type: 'enum', values: ['5', '10'], default: '5', label: 'Length (seconds)' },
            { name: 'generate_audio', type: 'bool', default: false, label: 'Generate sound' },
        ],
        pricing: { unit: 'second', usdMicros: 140000, note: 'conflicting published prices; higher figure used' },
        toProvider(p, media) {
            return { start_image_url: media.image.url, prompt: p.prompt, duration: p.duration, generate_audio: p.generate_audio, enable_safety_checker: true };
        },
        estimate(p) { return Number(p.duration) * 140000; },
        actual(p) { return Number(p.duration) * 140000; },
        parse: videoOut,
        typicalSeconds: 300,
    },
    {
        id: 'kokoro-en', name: 'Kokoro (American English)', tier: 'fast',
        description: 'Natural text to speech with 20 voices.',
        provider: 'fal', endpoint: 'fal-ai/kokoro/american-english', category: 'audio', task: 'text_to_speech',
        commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial use permitted".',
        params: [
            { name: 'prompt', type: 'text', required: true, min: 1, max: 5000, label: 'Script' },
            {
                name: 'voice', type: 'enum', default: 'af_heart', label: 'Voice',
                values: ['af_heart', 'af_alloy', 'af_aoede', 'af_bella', 'af_jessica', 'af_kore', 'af_nicole', 'af_nova', 'af_river', 'af_sarah', 'af_sky',
                    'am_adam', 'am_echo', 'am_eric', 'am_fenrir', 'am_liam', 'am_michael', 'am_onyx', 'am_puck', 'am_santa'],
            },
            { name: 'speed', type: 'number', min: 0.5, max: 2, default: 1, step: 0.1, label: 'Speed' },
        ],
        pricing: { unit: 'kchar', usdMicros: 20000 },
        toProvider(p) { return { prompt: p.prompt, voice: p.voice, speed: p.speed, enable_safety_checker: true }; },
        estimate(p) { return Math.ceil((p.prompt.length * 20000) / 1000); },
        actual(p) { return Math.ceil((p.prompt.length * 20000) / 1000); },
        parse: audioOut('audio'),
    },
    {
        id: 'stable-audio', name: 'Stable Audio Open', tier: 'tool',
        description: 'Sound effects and short ambient loops up to 47 seconds.',
        provider: 'fal', endpoint: 'fal-ai/stable-audio', category: 'audio', task: 'sound_effect',
        commercialUse: 'restricted',
        licenceNote: 'Stable Audio Open weights are under the Stability AI Community License; check revenue thresholds before enabling.',
        params: [prompt, { name: 'seconds_total', type: 'int', min: 1, max: 47, default: 10, label: 'Length (seconds)' }],
        pricing: null,
        toProvider(p) { return { prompt: p.prompt, seconds_total: p.seconds_total, enable_safety_checker: true }; },
        estimate() { return null; },
        actual() { return null; },
        parse: audioOut('audio_file'),
    },
    {
        id: 'whisper', name: 'Whisper transcription', tier: 'tool',
        description: 'Transcribe or translate speech from an audio file.',
        provider: 'fal', endpoint: 'fal-ai/whisper', category: 'audio', task: 'transcribe',
        commercialUse: 'permitted', licenceNote: 'fal.ai lists commercial use for this endpoint.',
        params: [
            { name: 'audio', type: 'media', media: 'audio', required: true, label: 'Audio file' },
            { name: 'task', type: 'enum', values: ['transcribe', 'translate'], default: 'transcribe', label: 'Task' },
        ],
        pricing: null,
        toProvider(p, media) { return { audio_url: media.audio.url, task: p.task, chunk_level: 'segment' }; },
        estimate() { return null; },
        actual() { return null; },
        parse: (result) => (typeof result.text === 'string' ? [{ kind: 'text', text: result.text, contentType: 'text/plain' }] : []),
    },
    {
        id: 'hunyuan3d-v2', name: 'Hunyuan3D 2', tier: 'quality',
        description: 'Turn one image into a 3D mesh (GLB). Optional textures.',
        provider: 'fal', endpoint: 'fal-ai/hunyuan3d/v2', category: '3d', task: 'image_to_3d',
        commercialUse: 'permitted', licenceNote: 'fal.ai: "Commercial use permitted".',
        params: [sourceImage(), { name: 'textured_mesh', type: 'bool', default: false, label: 'Textured (3x price)' }, seed],
        // $0.16 per generation; fal's schema says a textured mesh costs three times a white one.
        pricing: { unit: 'request', usdMicros: 160000 },
        toProvider(p, media) {
            return { input_image_url: media.image.url, textured_mesh: p.textured_mesh, ...(p.seed !== undefined ? { seed: p.seed } : {}), enable_safety_checker: true };
        },
        estimate(p) { return p.textured_mesh ? 480000 : 160000; },
        actual(p) { return p.textured_mesh ? 480000 : 160000; },
        parse: meshOut,
        typicalSeconds: 90,
    },
    {
        id: 'trellis', name: 'TRELLIS', tier: 'fast',
        description: 'Fast image to 3D with baked textures.',
        provider: 'fal', endpoint: 'fal-ai/trellis', category: '3d', task: 'image_to_3d',
        commercialUse: 'unverified', licenceNote: 'Upstream licence (microsoft/TRELLIS) not yet reviewed.',
        params: [sourceImage(), seed],
        pricing: { unit: 'request', usdMicros: 20000 },
        defaultEnabled: false,
        toProvider(p, media) { return { image_url: media.image.url, ...(p.seed !== undefined ? { seed: p.seed } : {}), enable_safety_checker: true }; },
        estimate() { return 20000; },
        actual() { return 20000; },
        parse: meshOut,
    },
];

const BY_ID = new Map(MODELS.map((m) => [m.id, m]));

const CATEGORIES = ['image', 'video', 'audio', '3d'];

function get(id) {
    return BY_ID.get(id) || null;
}

module.exports = { MODELS, get, CATEGORIES, SIZES, billedMegapixels };
