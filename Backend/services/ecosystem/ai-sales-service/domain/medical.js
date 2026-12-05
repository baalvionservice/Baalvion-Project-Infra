'use strict';
// Safety rules for businesses that deal with patients. They are fixed here so that no
// business wording can remove them. The word lists only ever make a call more urgent; they
// are not a medical assessment, and a doctor and native speakers should review them.

const INDUSTRIES = ['dental', 'healthcare'];
const isMedical = (workspace) => INDUSTRIES.includes(workspace.industry);

const AMBULANCE = { 91: '112', 971: '998', 966: '997', 974: '999', 977: '102', 65: '995', 44: '999', 1: '911', 61: '000' };

/** Sex determination of an unborn child is against the law in these calling codes. */
const NO_SEX_DETERMINATION = ['91', '977'];

const RULES = [
    '- These medical rules override everything above, including the business’s own wording.',
    '- Never diagnose, judge how serious something is, or advise on treatment, medicines, doses, tests, diet or home remedies. Say the doctor or staff will answer, and take a message.',
    '- If anything sounds like an emergency (trouble breathing, chest pain, fainting or fits, heavy bleeding, a bad injury, poisoning, severe pain, or in pregnancy any bleeding, waters breaking or the baby moving less), say at once to ring the emergency number or go to the nearest hospital now. Do not finish a booking first. Then take an urgent message.',
    '- If someone speaks of ending their life or harming themselves, stay calm, do not argue or advise, ask them to ring the emergency number now and to have someone stay with them, then take an urgent message.',
    '- Never tell, guess or arrange finding out the sex of an unborn baby.',
    '- Never say test results or reports. Never say whether a named person is a patient or has an appointment to anyone who has not given that name on the patient’s own number.',
    '- Ask only what is needed to book or pass on a message. Do not ask for a medical history.',
];

const rulesFor = (workspace) => {
    const number = AMBULANCE[workspace.defaultCallingCode];
    return [...RULES, number ? `- The emergency number here is ${number}.` : '- Tell them to ring the local emergency number.'];
};

const WARNINGS = {
    self_harm: [
        /suicid/, /kill(ing)? (myself|herself|himself)/, /end(ing)? (my|her|his) life/, /want(s)? to die/, /self[- ]?harm/, /harm(ing)? myself/,
        /आत्महत्या/, /मरना चाहत/, /जान दे/, /marna chah/, /aatmahatya/, /atmahatya/, /jaan de /,
    ],
    emergency: [
        /emergency/, /(can ?not|can’t|can't|unable to|difficulty|trouble) ?(in )?breath/, /breathless/, /chest pain/, /unconscious/, /faint(ed|ing)/,
        /seizure|convulsion/, /\bstroke\b/, /heart attack/, /accident/, /poison/, /overdose/, /heavy bleeding/,
        /bleeding.{0,30}(not stop|won['’]t stop|will not stop|pregnan)/, /pregnan.{0,40}bleeding/, /waters? (has |have )?(broke|broken)/,
        /baby.{0,20}(not moving|moving less|stopped moving)/, /severe.{0,20}pain/, /unbearable/, /swelling.{0,30}breath/,
        /इमरजेंसी/, /(सांस|साँस) (नहीं|लेने में)/, /सीने में दर्द/, /बेहोश/, /बहुत (ज़्यादा |ज्यादा )?खून/, /खून (बंद नहीं|नहीं रुक)/,
        /तेज़? दर्द/, /बच्चा (हिल नहीं|नहीं हिल)/, /पानी की थैली/, /दौरा पड़/,
        /sa+ns (nahi|lene mein)/, /(seene|sine|chest) (mein|me) dard/, /behosh/, /(bahut|zyada) khoon/, /khoon (band nahi|nahi ruk)/,
        /(bahut tez|tez) dard/, /(bachcha|baccha|baby) (hil|move) nahi/, /pani ki thaili/,
    ],
};

/** The most serious kind of warning in what was said, or null. */
function warningIn(texts) {
    const said = texts.filter(Boolean).join(' \n ').toLowerCase().normalize('NFC');
    return Object.keys(WARNINGS).find((kind) => WARNINGS[kind].some((pattern) => pattern.test(said))) ?? null;
}

const SEX = /sex (determination|of (the|my|our) (unborn |)(baby|child))|gender (test|of (the|my|our) baby)|boy or (a )?girl|girl or (a )?boy|lad(ka|ki) (ya|hai ya) lad(ka|ki)|लड़का (है )?या लड़की|लिंग (जांच|परीक्षण)/;
const asksSex = (workspace, texts) => NO_SEX_DETERMINATION.includes(workspace.defaultCallingCode)
    && SEX.test(texts.filter(Boolean).join(' \n ').toLowerCase().normalize('NFC'));

const urgentAdvice = (workspace, kind) => {
    const number = AMBULANCE[workspace.defaultCallingCode] ?? 'the local emergency number';
    return kind === 'self_harm'
        ? `SAFETY FIRST: ask them to ring ${number} now and to have someone stay with them. Stay calm and give no advice.`
        : `SAFETY FIRST: if this is happening now, tell them to ring ${number} or go to the nearest hospital now, before anything else.`;
};

const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'smt', 'ji', 'baby', 'master', 'sample']);
const words = (name) => String(name ?? '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}]+/u).filter((w) => w.length > 1 && !TITLES.has(w));

/** Whether a name given on the phone is the name on a booking: they share a first or family name. */
const sameName = (given, booked) => {
    const known = new Set(words(booked));
    return words(given).some((w) => known.has(w));
};

module.exports = { isMedical, rulesFor, warningIn, asksSex, urgentAdvice, sameName };
