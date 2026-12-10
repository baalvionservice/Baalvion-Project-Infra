'use strict';
// Our own tag for what a channel is about, and a rough ad-revenue range for it. Pure.
// Neither is YouTube data: the screen must say so, and both stay off until YouTube accepts the derived-metrics amendment.
const { estimateRevenue, DEFAULT_RPM } = require('./research');

// name, which rate group it is priced as, words looked for in titles and tags, YouTube topics that point to it.
const NICHES = [
    ['Finance and business', 'finance', /\b(financ\w*|invest\w*|stocks?|crypto\w*|bitcoin|money|trading|business|startups?|loans?|insurance|tax(es)?|econom\w*|mutual funds?)\b/i, []],
    ['Technology', 'tech', /\b(tech\w*|software|coding|code|programming|developers?|apps?|android|iphone|ai|cloud|api|computers?|laptops?|smartphones?|gadgets?|python|javascript)\b/i, ['Technology']],
    ['History', 'history', /\b(history|historical|ancient|empires?|civili[sz]ations?|medieval|dynasty|world war)\b/i, []],
    ['Education and science', 'other', /\b(explained|lessons?|tutorials?|courses?|science|physics|maths?|biology|chemistry|exam|study|lecture)\b/i, ['Knowledge']],
    ['Gaming', 'entertainment', /\b(gaming|gameplay|walkthrough|minecraft|roblox|fortnite|gta|pubg|free fire|esports)\b/i, ['Video_game_culture', 'Action_game', 'Role-playing_video_game', 'Strategy_video_game']],
    ['Music', 'entertainment', /\b(songs?|official (music )?video|lyrics?|remix|album|singer|beats)\b/i, ['Music']],
    ['Comedy and entertainment', 'entertainment', /\b(comedy|funny|pranks?|challenge|reaction|vlogs?|movies?|trailers?|celebrity)\b/i, ['Entertainment', 'Humour', 'Film', 'Television_program']],
    ['News and politics', 'other', /\b(news|breaking|elections?|politics|government|parliament)\b/i, ['Politics']],
    ['Food', 'other', /\b(recipes?|cooking|kitchen|food|baking|street food)\b/i, ['Food']],
    ['Health and fitness', 'other', /\b(health|fitness|workout|yoga|diet|weight loss|doctor)\b/i, ['Health', 'Physical_fitness']],
    ['Travel', 'other', /\b(travel|tour|trip|destinations?)\b/i, ['Tourism']],
    ['Cars and bikes', 'other', /\b(cars?|bikes?|motorcycles?|automobile|test drive)\b/i, ['Vehicle']],
    ['Sport', 'other', /\b(cricket|football|soccer|basketball|match highlights|tournament)\b/i, ['Sport', 'Association_football', 'Cricket', 'Basketball']],
];

const topicNames = (categories) => (categories ?? []).map((u) => decodeURIComponent(String(u).split('/wiki/')[1] ?? '')).filter(Boolean);

/** The best-matching niche: the share of recent videos using its words, helped by a matching YouTube topic. */
const detectNiche = (recent, categories) => {
    const videos = recent ?? [];
    const topics = topicNames(categories);
    const scored = NICHES.map(([name, group, words, own]) => {
        const matched = videos.filter((v) => words.test([v.title, ...(v.tags ?? [])].join(' '))).length;
        const share = videos.length ? matched / videos.length : 0;
        const topic = topics.find((t) => own.includes(t)) ?? null;
        return { name, group, matched, share, topic, score: share + (topic ? 0.3 : 0) };
    }).sort((a, b) => b.score - a.score);
    const best = scored[0];
    const youtube_topics = topics.map((t) => t.replace(/_/g, ' ').replace(/ \(.*\)$/, ''));
    if (best.score < 0.25) return { name: null, group: 'other', clear: false, matched: 0, of: videos.length, youtube_topics };
    return { name: best.name, group: best.group, clear: best.share >= 0.5, matched: best.matched, of: videos.length, youtube_topics };
};

/** Channels aimed at India earn far less per view than the group rates assume: country, or most titles in an Indian script. */
const indian = (country, recent) => country === 'IN'
    || (recent ?? []).filter((v) => /[ऀ-෿]/.test(v.title)).length > (recent ?? []).length / 2;

/** Ad revenue range, in US dollars, for the views of the last 30 days' uploads. Null when there is nothing to price. */
const revenueEstimate = (niche, country, recent, pace) => {
    if (!pace.month_views) return null;
    const group = indian(country, recent) ? 'india' : niche.group;
    const views = { views_30d: pace.month_views, shorts_view_share: 0 };
    const month = (recent ?? []).filter((v) => Date.now() - Date.parse(v.published) <= 30 * 86_400_000);
    const shortViews = month.filter((v) => v.seconds <= 180).reduce((n, v) => n + v.views, 0);
    views.shorts_view_share = shortViews / (month.reduce((n, v) => n + v.views, 0) || 1);
    const { low, high } = estimateRevenue(views, group, DEFAULT_RPM);
    return { month_low: low, month_high: high, year_low: low * 12, year_high: high * 12, views: pace.month_views, priced_as: group, rpm_long: DEFAULT_RPM[group].long, rpm_short: DEFAULT_RPM[group].short, currency: 'USD' };
};

const estimatesOn = (env = process.env) => env.RESEARCH_CHANNEL_ESTIMATES === 'true';

module.exports = { detectNiche, revenueEstimate, estimatesOn, NICHES };
