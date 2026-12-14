'use strict';
const { parseImage } = require('../service/channelProofImage');

const url = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2];

describe('listing screenshot parsing', () => {
    it('accepts a real image', () => expect(parseImage(url('image/png', PNG), 100).mime).toBe('image/png'));
    it('refuses a renamed file, an oversized one and other types', () => {
        expect(parseImage(url('image/png', [0x4d, 0x5a, 0, 0]), 100)).toBeNull();
        expect(parseImage(url('image/png', PNG), 5)).toBeNull();
        expect(parseImage(url('image/svg+xml', '<svg/>'), 100)).toBeNull();
    });
});
