'use strict';
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'dummy';
const fs = require('fs');
const path = require('path');

const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'nightlifeRoutes.js'), 'utf8');

describe('applying to a locals listing', () => {
    const line = routes.split('\n').find((l) => l.startsWith("router.post('/nightlife/locals/:slug/applications'"));

    it('needs a signed-in user', () => expect(line).toContain('...authMw'));
    it('does not ask for a membership', () => expect(line).not.toContain('requireAccessPass'));
});
