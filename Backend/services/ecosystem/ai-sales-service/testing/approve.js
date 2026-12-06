'use strict';
// Takes a workspace through a real submission and approval, for tests about what comes after.
const compliance = require('../service/compliance');

const details = {
    legalName: 'Test Developer Pvt Ltd',
    companyRegistrationNumber: 'TEST-REG-1',
    registeredAddress: '1 Test Road, Pune',
    officialEmail: 'office@example.com',
    businessDescription: 'Sells test flats.',
    representativeName: 'Test Person',
    representativeDesignation: 'Director',
    useCases: ['promotional'],
    scripts: [{ title: 'Greeting', useCase: 'promotional', language: 'en', text: 'Hello, this is a test script.' }],
    consentProcess: 'Website form with a tick box.',
    complaintContact: 'complaints@example.com',
};

async function approve(workspace, { operator = 'op', actor = 'alice', useCase = 'promotional', ...overrides } = {}) {
    const declared = { ...details, useCases: [useCase], scripts: [{ ...details.scripts[0], useCase }] };
    await compliance.save(workspace, actor, { details: declared, pan: 'ABCDE1234F', confirmReapproval: true });
    const submitted = await compliance.submit(workspace, actor);
    await compliance.platform.decide(operator, workspace.id, {
        decision: 'approve', revision: submitted.revision, note: 'Approved for automated tests.',
        approvedUseCases: [useCase], approvedNumbers: 'Test series', requiresPreferenceCheck: false,
        ...overrides,
    });
}

module.exports = { approve, details };
