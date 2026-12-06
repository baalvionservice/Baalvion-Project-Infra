'use strict';

const USE_CASES = ['promotional', 'service', 'transactional'];
const LANGUAGES = ['hi', 'mr', 'en', 'hinglish'];
const SUBMITTABLE = ['not_submitted', 'documents_pending', 'rejected'];

const DECISIONS = {
    approve: { from: ['under_review'], to: 'approved' },
    request_documents: { from: ['under_review'], to: 'documents_pending' },
    reject: { from: ['under_review'], to: 'rejected' },
    suspend: { from: ['not_submitted', 'documents_pending', 'under_review', 'approved', 'rejected'], to: 'suspended' },
    lift_suspension: { from: ['suspended'], to: 'not_submitted' },
};

/**
 * What must be filled in before a review can start. Telecom registration numbers and
 * permitted number series are deliberately absent: which apply depends on the kind of
 * call, and the administrator decides that during review.
 */
const REQUIRED = {
    legalName: 'Legal company name',
    companyRegistrationNumber: 'Company registration number',
    registeredAddress: 'Registered address',
    officialEmail: 'Official email',
    businessDescription: 'Business description',
    representativeName: 'Authorised representative',
    representativeDesignation: 'Representative’s designation',
    useCases: 'Calling use cases',
    scripts: 'At least one call script',
    consentProcess: 'How consent is collected',
    complaintContact: 'Complaint contact',
};

function missingForSubmission(details, hasPan) {
    const missing = Object.entries(REQUIRED)
        .filter(([key]) => !details[key] || (Array.isArray(details[key]) && !details[key].length))
        .map(([, label]) => label);
    if (!hasPan) missing.push('PAN');
    // Every declared kind of call needs wording the reviewer can read.
    for (const useCase of details.useCases || []) {
        if (details.scripts?.length && !details.scripts.some((s) => s.useCase === useCase)) {
            missing.push(`A script for ${useCase} calls`);
        }
    }
    return missing;
}

/** Changing what was declared withdraws any review or approval of it. A suspension stays. */
const statusAfterEdit = (status) => (['suspended', 'documents_pending'].includes(status) ? status : 'not_submitted');

/** YYYY-MM-DD on the given clock. */
const dayIn = (timeZone, date) => new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);

const isLive = (profile, timeZone, now) => profile?.status === 'approved'
    && (!profile.validUntil || dayIn(timeZone, now) <= profile.validUntil);

/** Whether the preference register allows ringing a number, given the latest recorded check. */
function preferenceState(profile, check, now) {
    // A recorded block holds until a later check says otherwise.
    if (check?.result === 'blocked') return 'blocked';
    if (!profile?.requiresPreferenceCheck) return 'ok';
    const fresh = check && now - new Date(check.checkedAt) <= profile.preferenceCheckDays * 86_400_000;
    return fresh ? 'ok' : 'missing';
}

module.exports = {
    USE_CASES, LANGUAGES, SUBMITTABLE, DECISIONS, REQUIRED,
    missingForSubmission, statusAfterEdit, dayIn, isLive, preferenceState,
};
