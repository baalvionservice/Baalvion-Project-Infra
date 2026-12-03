'use strict';
// The YouTube policy pages the risk checker points to. The summaries are short paraphrases written by us to explain a concern; they are NOT
// YouTube's wording. YouTube changes its policies, so every report carries the version below and whether a person at Baalvion has confirmed
// these links against the live pages (staff action: POST /staff/research/policies/reviewed). Until then, reports say the references are unconfirmed.

const VERSION = '2026-12-02';
const POLICIES = {
    community: { name: 'YouTube Community Guidelines', url: 'https://www.youtube.com/howyoutubeworks/policies/community-guidelines/', about: 'The overall rules for what can be on YouTube.' },
    spam: { name: 'Spam, deceptive practices and scams policies', url: 'https://support.google.com/youtube/answer/2801973', about: 'Covers misleading titles, thumbnails and descriptions, fake engagement, and scams.' },
    monetization: { name: 'YouTube channel monetization policies', url: 'https://support.google.com/youtube/answer/1311392', about: 'Includes the rules on reused content and on inauthentic (mass-produced or repetitive) content for monetised channels.' },
    ypp: { name: 'YouTube Partner Program overview and eligibility', url: 'https://support.google.com/youtube/answer/72851', about: 'The current eligibility thresholds and how applications are reviewed. Check this page for today\'s numbers.' },
    copyright: { name: 'Copyright on YouTube', url: 'https://support.google.com/youtube/answer/2797466', about: 'How copyright claims, takedowns and strikes work.' },
    fair_use: { name: 'Fair use on YouTube', url: 'https://support.google.com/youtube/answer/9783148', about: 'What YouTube says about fair use. It is a legal question that only a court decides.' },
    synthetic: { name: 'Disclosing altered or synthetic content', url: 'https://support.google.com/youtube/answer/14328491', about: 'When creators must tell viewers that realistic content was made or altered with AI or similar tools.' },
    advertiser: { name: 'Advertiser-friendly content guidelines', url: 'https://support.google.com/youtube/answer/6162278', about: 'Which topics may earn limited or no ads.' },
    limits: { name: 'Upload field limits in YouTube Studio', url: null, about: 'Studio itself refuses titles over 100 characters, descriptions over 5,000 bytes and tags over 500 characters in total.' },
};

/** The version plus whether staff have confirmed the links; read from settings so it can change without a release. */
const status = async () => {
    const row = await require('../models').MediaResearchSetting.findByPk('policy_reviewed_at');
    const v = row && row.value;
    return { version: VERSION, staff_reviewed: Boolean(v && v.date && v.version === VERSION), reviewed_at: v && v.version === VERSION ? v.date : null };
};

module.exports = { VERSION, POLICIES, status };
