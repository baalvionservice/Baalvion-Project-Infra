'use strict';
// Orders candidate models for a request. Pure: everything it weighs is passed in, and each figure
// carries where it came from so the answer can say what it rests on.

const MODES = ['auto', 'best_quality', 'lowest_cost'];

// An editorial label in the catalogue, not a measurement.
const TIER_RANK = { premium: 3, quality: 2, fast: 1, tool: 1 };

const WEIGHTS = { quality: 0.45, cost: 0.35, speed: 0.1, reliability: 0.1 };

// Benchmark scores are only compared when every candidate has one; otherwise a scored model
// would be judged on a different scale from an unscored one.
function qualityBasis(candidates) {
    return candidates.every((c) => c.quality.score !== null) ? 'benchmark' : 'catalogue_tier';
}

const qualityValue = (c, basis) => (basis === 'benchmark' ? c.quality.score / 100 : (TIER_RANK[c.model.tier] || 1) / 3);

function rank(candidates, mode) {
    const basis = qualityBasis(candidates);
    const list = candidates.map((c) => ({ ...c, qualityValue: qualityValue(c, basis) }));
    const stable = (a, b) => a.priority - b.priority || a.model.sort - b.model.sort || a.model.id.localeCompare(b.model.id);

    if (mode === 'lowest_cost') {
        list.sort((a, b) => a.credits - b.credits || b.qualityValue - a.qualityValue || stable(a, b));
        return { list, qualityBasis: basis, signals: ['cost', 'quality'] };
    }
    if (mode === 'best_quality') {
        list.sort((a, b) => b.qualityValue - a.qualityValue || a.credits - b.credits || stable(a, b));
        return { list, qualityBasis: basis, signals: ['quality', 'cost'] };
    }

    // auto: a signal counts only when every candidate has it, and the weights are rescaled.
    const signals = ['quality', 'cost'];
    if (list.every((c) => c.seconds.measured)) signals.push('speed');
    if (list.every((c) => c.successRate !== null)) signals.push('reliability');
    const total = signals.reduce((s, k) => s + WEIGHTS[k], 0);
    const cheapest = Math.min(...list.map((c) => c.credits));
    const quickest = signals.includes('speed') ? Math.min(...list.map((c) => c.seconds.value)) : 0;
    const parts = {
        quality: (c) => c.qualityValue,
        cost: (c) => cheapest / c.credits,
        speed: (c) => quickest / Math.max(c.seconds.value, 0.001),
        reliability: (c) => c.successRate,
    };
    for (const c of list) c.score = Math.round((signals.reduce((s, k) => s + WEIGHTS[k] * parts[k](c), 0) / total) * 1000) / 1000;
    list.sort((a, b) => b.score - a.score || a.credits - b.credits || stable(a, b));
    return { list, qualityBasis: basis, signals };
}

function explain(mode, ranked, chosen, { maxCredits }) {
    const quality = ranked.qualityBasis === 'benchmark' ? 'recorded benchmark score' : 'catalogue tier (an editorial label, not a benchmark)';
    const within = maxCredits ? ` within your limit of ${maxCredits} credits` : '';
    if (ranked.list.length === 1) return `Only ${chosen.model.name} supports this request${within}.`;
    if (mode === 'lowest_cost') return `${chosen.model.name} has the lowest listed price of ${ranked.list.length} models that support this request${within}: ${chosen.credits} credits.`;
    if (mode === 'best_quality') return `${chosen.model.name} ranks highest by ${quality}${within}.`;
    const used = { quality, cost: 'price', speed: 'measured generation time', reliability: 'measured success rate' };
    const names = ranked.signals.map((s) => used[s]);
    return `${chosen.model.name} scores best of ${ranked.list.length} weighing ${names.slice(0, -1).join(', ')} and ${names.at(-1)}${within}.`;
}

module.exports = { rank, explain, MODES, TIER_RANK, WEIGHTS };
