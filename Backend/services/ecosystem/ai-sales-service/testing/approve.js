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

async function approve(workspace, { operator = 'op', ...overrides } = {}) {
    await compliance.save(workspace, 'alice', { details, pan: 'ABCDE1234F', confirmReapproval: true });
    const submitted = await compliance.submit(workspace, 'alice');
    await compliance.platform.decide(operator, workspace.id, {
        decision: 'approve', revision: submitted.revision, note: 'Approved for automated tests.',
        approvedUseCases: ['promotional'], approvedNumbers: 'Test series', requiresPreferenceCheck: false,
        ...overrides,
    });
}

module.exports = { approve, details };
