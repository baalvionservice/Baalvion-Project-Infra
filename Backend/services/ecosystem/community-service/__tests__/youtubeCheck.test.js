'use strict';
const { inspect } = require('../service/youtubeCheck');

const reply = (items, ok = true) => jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 403, json: async () => ({ items }) });

describe('youtube check', () => {
    const realFetch = global.fetch;
    afterEach(() => { global.fetch = realFetch; delete process.env.YOUTUBE_API_KEY; });

    it('is off without a key', async () => {
        await expect(inspect('https://www.youtube.com/@hrt')).rejects.toMatchObject({ code: 'YOUTUBE_CHECK_OFF' });
    });
    it('reports public figures and nothing private', async () => {
        process.env.YOUTUBE_API_KEY = 'test-key';
        global.fetch = reply([{ snippet: { title: 'HRT', description: 'hello' }, statistics: { subscriberCount: '10', videoCount: '2', viewCount: '99' } }]);
        await expect(inspect('https://www.youtube.com/@hrt')).resolves.toEqual({ title: 'HRT', subscribers: 10, videos: 2, totalViews: 99 });
        expect(global.fetch.mock.calls[0][0]).toContain('forHandle=%40hrt');
    });
    it('never puts the key in an error', async () => {
        process.env.YOUTUBE_API_KEY = 'secret-key';
        global.fetch = reply([], false);
        const err = await inspect('https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv').catch((e) => e);
        expect(err.code).toBe('YOUTUBE_UNAVAILABLE');
        expect(err.message).not.toContain('secret-key');
    });
});
