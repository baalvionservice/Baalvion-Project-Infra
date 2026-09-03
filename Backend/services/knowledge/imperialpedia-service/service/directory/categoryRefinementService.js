/**
 * Refines a business into a LEAF category its provider's taxonomy could not reach.
 *
 * THE PROBLEM
 *
 * Overture's categories are coarser than this directory's taxonomy. It emits `home_service`
 * where we have Plumbers, Electricians and Roofers; `restaurant` where we have Italian,
 * Japanese and Bakeries. The result was 55 leaf categories with zero listings — and they are
 * the commercially valuable ones, because "plumbers in chicago" is a query with buying intent
 * in a way that "home services in chicago" is not.
 *
 * WHY THIS IS NOT GUESSWORK
 *
 * A rule fires only when BOTH hold:
 *
 *   1. the business NAME matches the pattern, and
 *   2. the business ALREADY belongs to the rule's root category.
 *
 * The second condition does the real work. Measured on Chicago, 226 of 243 businesses whose
 * name matched /dental/ were already in Health & Medical; the 17 that were not are dental
 * SCHOOLS, dental SUPPLY shops and a dental charity — precisely the false positives a
 * name-only rule would produce, excluded without anyone enumerating them. A business is never
 * moved between roots; the provider's classification is refined, never overridden.
 *
 * A name is also not our invention. "Joe's Plumbing" describes itself as a plumber; recording
 * that is reading the business's own words, not characterising it on its behalf.
 *
 * ADDED AS SECONDARY, NEVER PRIMARY
 *
 * The refined category is attached with is_primary = false. Making it primary would change
 * primaryCategoryOf and therefore the business's CANONICAL URL, silently 301-ing pages that
 * may already be indexed — a large, invisible churn in exchange for a tidier path. As a
 * secondary the listing appears on the leaf page, which is the entire point, and its own URL
 * does not move.
 */
const RULES = require('./categoryRefinementRules.json').rules;

/**
 * Compiles the rule set once.
 *
 * `\m` and `\M` are Postgres word boundaries; the equivalent in JavaScript is \b. Patterns are
 * authored without anchors so they can be used by either, and are wrapped here.
 */
function compile() {
    return RULES.map((rule) => ({
        ...rule,
        regex: new RegExp(`\\b${rule.pattern}\\b`, 'i'),
    }));
}

const COMPILED = compile();

/**
 * Which leaf categories a business qualifies for.
 *
 * `rootSlugs` is the set of root categories it already belongs to. Returns leaf slugs; the
 * caller is responsible for checking the leaf actually exists and is a child of that root,
 * because a rule pointing at a category nobody created must fail loudly rather than silently
 * attaching nothing.
 */
function leavesFor({ name, rootSlugs }) {
    if (!name || !rootSlugs || rootSlugs.length === 0) return [];
    const roots = new Set(rootSlugs);
    const out = [];
    for (const rule of COMPILED) {
        if (!roots.has(rule.root)) continue;
        if (!rule.regex.test(name)) continue;
        out.push(rule.leaf);
    }
    // A name like "Smith Dental & Orthodontics Spa" can legitimately match twice; de-duplicate
    // rather than attempting to rank, since both are true of the business.
    return [...new Set(out)];
}

module.exports = { RULES, leavesFor, compile };
