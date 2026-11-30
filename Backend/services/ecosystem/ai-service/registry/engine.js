'use strict';
// Turns a model record (data) into a provider request, a price and normalised outputs. Nothing
// here knows any particular model: a new model is a new row, not new code.
//
// input_map: JSON with placeholders. "$name" is a parameter, "$int:name" the same as a number,
// "$media.name" a file URL, "$size" {width,height}, "$width"/"$height". Anything else is literal.
// A key whose placeholder has no value is left out.
//
// output_map: { kind, list: path to the results, url, width, height, contentType, text, nsfw }.
//
// pricing: { unit: megapixel|image|second|kchar|request|mtok, usdMicros (for mtok: per million
// input tokens, with outputUsdMicros per million output tokens), multipliers?: [{param,
// equals, times}], byParam?: { param, values: { value: usdMicros } } }.

const MP = 1_000_000;

const SIZE_TABLES = {
    // Just under whole megapixels: some providers round billing up per megapixel.
    standard: {
        standard: {
            '1:1': [992, 992], '4:3': [1152, 864], '3:4': [864, 1152], '3:2': [1216, 816],
            '2:3': [816, 1216], '16:9': [1328, 752], '9:16': [752, 1328], '21:9': [1520, 656],
        },
        hd: {
            '1:1': [1408, 1408], '4:3': [1632, 1216], '3:4': [1216, 1632], '3:2': [1728, 1152],
            '2:3': [1152, 1728], '16:9': [1872, 1056], '9:16': [1056, 1872], '21:9': [2144, 928],
        },
    },
    // Multiples of 64, no side above 1440.
    mp64: {
        standard: {
            '1:1': [1024, 1024], '4:3': [1152, 896], '3:4': [896, 1152], '3:2': [1216, 832],
            '2:3': [832, 1216], '16:9': [1344, 768], '9:16': [768, 1344], '21:9': [1344, 576],
        },
    },
};

const billedMegapixels = (w, h) => Math.ceil((w * h) / MP);

function dims(model, params) {
    const table = SIZE_TABLES[model.constraints?.sizeTable || 'standard'];
    const set = table[params.quality || 'standard'] || table.standard;
    return set[params.aspect_ratio || '1:1'] || set['1:1'];
}

function resolve(value, ctx) {
    if (typeof value === 'string' && value.startsWith('$')) {
        const ref = value.slice(1);
        if (ref === 'size') { const [width, height] = dims(ctx.model, ctx.params); return { width, height }; }
        if (ref === 'width') return dims(ctx.model, ctx.params)[0];
        if (ref === 'height') return dims(ctx.model, ctx.params)[1];
        if (ref.startsWith('media.')) return ctx.media?.[ref.slice(6)]?.url;
        if (ref.startsWith('int:')) { const v = ctx.params[ref.slice(4)]; return v === undefined ? undefined : Number(v); }
        const v = ctx.params[ref];
        return v === '' ? undefined : v;
    }
    if (Array.isArray(value)) return value.map((v) => resolve(v, ctx)).filter((v) => v !== undefined);
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            const r = resolve(v, ctx);
            if (r !== undefined) out[k] = r;
        }
        return out;
    }
    return value;
}

const buildInput = (model, params, media = {}) => {
    const input = resolve(model.inputMap, { model, params, media });
    return model.constraints?.maxOutputTokens ? { ...input, max_output_tokens: model.constraints.maxOutputTokens } : input;
};

const at = (obj, path) => (path ? String(path).split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj) : obj);

function parseOutput(model, raw) {
    const m = model.outputMap;
    if (m.kind === 'text') {
        const text = at(raw, m.text || 'text');
        return typeof text === 'string' ? [{ kind: 'text', text, contentType: 'text/plain' }] : [];
    }
    const found = at(raw, m.list);
    const items = Array.isArray(found) ? found : found ? [found] : [];
    return items
        .map((item) => ({
            kind: m.kind,
            url: m.url ? at(item, m.url) : item,
            width: m.width ? at(item, m.width) : undefined,
            height: m.height ? at(item, m.height) : undefined,
            contentType: m.contentType ? at(item, m.contentType) : undefined,
            flagged: m.itemNsfw ? Boolean(at(item, m.itemNsfw)) : false,
        }))
        .filter((o) => typeof o.url === 'string' && o.url);
}

// True when the provider says every result was blanked by its safety filter.
function allBlocked(model, raw, parsed) {
    const flags = model.outputMap.nsfw ? at(raw, model.outputMap.nsfw) : null;
    if (Array.isArray(flags) && flags.length && flags.every(Boolean)) return true;
    return parsed.length > 0 && parsed.every((o) => o.flagged);
}

function unitPrice(pricing, params) {
    let price = pricing.usdMicros;
    if (pricing.byParam) {
        const v = pricing.byParam.values[String(params[pricing.byParam.param])];
        if (v !== undefined) price = v;
    }
    for (const rule of pricing.multipliers || []) if (params[rule.param] === rule.equals) price *= rule.times;
    return price;
}

// Deliberately high, so the quote covers non-Latin scripts too.
const CHARS_PER_TOKEN = 2;

// `outputs` is empty when estimating; when reconciling it carries the real dimensions, and for text
// `tokens` carries what the provider counted. An estimate assumes the longest reply allowed.
function cost(model, params, media = {}, outputs = null, tokens = null) {
    const p = model.pricing;
    if (!p) return null;
    const price = unitPrice(p, params);
    const count = outputs ? outputs.length : (params.num_images || 1);
    switch (p.unit) {
        case 'image': return price * count;
        case 'request': return price;
        case 'mtok': {
            const used = tokens?.input || tokens?.output ? tokens : {
                input: Math.ceil((String(params.prompt || '').length + String(params.system || '').length) / CHARS_PER_TOKEN),
                output: model.constraints?.maxOutputTokens || 0,
            };
            return Math.ceil((used.input * price + used.output * p.outputUsdMicros) / MP);
        }
        case 'second': return Math.round(Number(params.duration || params.seconds_total || 0) * price);
        case 'kchar': return Math.ceil((String(params.prompt || '').length * price) / 1000);
        case 'megapixel': {
            const factor = Number(params.upscale_factor || 1);
            const [w, h] = media.image ? [media.image.width * factor, media.image.height * factor] : dims(model, params);
            if (outputs && outputs.length) return outputs.reduce((s, o) => s + billedMegapixels(o.width || w, o.height || h) * price, 0);
            return billedMegapixels(w, h) * count * price;
        }
        default: return null;
    }
}

module.exports = { SIZE_TABLES, dims, billedMegapixels, buildInput, parseOutput, allBlocked, cost };
