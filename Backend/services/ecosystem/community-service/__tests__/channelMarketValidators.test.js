'use strict';
const v = require('../validators/channelMarket');

const listing = {
    channelUrl: 'youtube.com/@HRT_Official', title: 'HRT', category: 'Gaming', niche: 'Gaming', language: 'Hindi', subscribers: 1000,
    videos: 10, views90d: 5000, watchHours90d: 200, subscribersGained90d: 50, price: 25000,
};

describe('channel market validators', () => {
    it('stores one canonical channel address', () => {
        expect(v.listingSchema.parse(listing).channelUrl).toBe('https://www.youtube.com/@hrt_official');
        const id = 'UCabcdefghijklmnopqrstuv';
        expect(v.listingSchema.parse({ ...listing, channelUrl: `https://m.youtube.com/channel/${id}?si=1` }).channelUrl)
            .toBe(`https://www.youtube.com/channel/${id}`);
    });
    it.each(['https://evil.com/@hrt', 'https://youtube.com.evil.com/@hrt', 'javascript:alert(1)', 'https://youtube.com/watch?v=abc'])(
        'refuses %s', (channelUrl) => expect(v.listingSchema.safeParse({ ...listing, channelUrl }).success).toBe(false));
    it.each([
        ['instagram.com/HRT.official?igsh=1', 'https://www.instagram.com/hrt.official/', 'instagram'],
        ['https://m.facebook.com/HrtOfficial/', 'https://www.facebook.com/hrtofficial', 'facebook'],
        ['facebook.com/profile.php?id=100012345', 'https://www.facebook.com/profile.php?id=100012345', 'facebook'],
        ['tiktok.com/@HRT', 'https://www.tiktok.com/@hrt', 'tiktok'],
    ])('recognises %s', (input, url, platform) => {
        expect(v.listingSchema.parse({ ...listing, channelUrl: input }).channelUrl).toBe(url);
        expect(v.platformOf(url)).toBe(platform);
    });
    it.each(['instagram.com/p/abc123', 'facebook.com/groups/abcdef', 'evil.com/instagram.com/hrt'])(
        'refuses the non-profile address %s', (channelUrl) => expect(v.listingSchema.safeParse({ ...listing, channelUrl }).success).toBe(false));
    it('requires the seller terms', () => {
        const seller = { handle: 'hrt', displayName: 'HRT', country: 'IN' };
        expect(v.sellerSchema.safeParse(seller).success).toBe(false);
        expect(v.sellerSchema.safeParse({ ...seller, acceptTerms: true }).success).toBe(true);
    });
    it('takes only a listed category', () => {
        expect(v.listingSchema.safeParse({ ...listing, category: 'Anything' }).success).toBe(false);
    });
    it('needs a reason to reject or suspend', () => {
        expect(v.sellerReviewSchema.safeParse({ status: 'suspended' }).success).toBe(false);
        expect(v.listingReviewSchema.safeParse({ status: 'rejected' }).success).toBe(false);
    });
});
