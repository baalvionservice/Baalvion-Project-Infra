'use strict';
/** Prints the client tools to create on the voice provider's agent: node scripts/voice-tools.js */
const { definitions } = require('../domain/agentTools');

console.log(JSON.stringify(definitions(), null, 2));
