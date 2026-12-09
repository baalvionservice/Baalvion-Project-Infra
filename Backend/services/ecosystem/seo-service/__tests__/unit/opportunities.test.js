'use strict';
const { opportunities, group, intentOf, curve } = require('../../service/opportunities');

const row = (key, clicks, impressions, position) => ({ key, clicks, impressions, ctr: clicks / impressions, position });

test('intent is read from plain words, brand first, and unknown stays unclear', () => {
    const brand = ['shopname'];
    expect(intentOf('shopname login', brand)).toBe('navigational');
    expect(intentOf('buy sourdough starter', brand)).toBe('transactional');
    expect(intentOf('best bread knife', brand)).toBe('commercial');
    expect(intentOf('how to feed a starter', brand)).toBe('informational');
    expect(intentOf('sourdough', brand)).toBe('unclear');
    expect(intentOf('bread near me', brand)).toBe('transactional');
});

test('queries that share a word are grouped under it, and loners go last', () => {
    const groups = group([row('sourdough starter recipe', 5, 100, 3), row('feed sourdough starter', 3, 80, 4), row('rye flour', 1, 400, 9), row('sourdough hydration', 2, 60, 5), row('zebra', 0, 5, 30)]);
    expect(groups[0]).toMatchObject({ topic: 'sourdough', queries: 3, clicks: 10, impressions: 240 });
    expect(groups.at(-1).topic).toBeNull();
    expect(group([]).length).toBe(0);
});

const site = [
    row('top query one', 300, 1000, 1.5), row('top query two', 150, 500, 2.5),
    row('almost there', 4, 900, 8), row('close call', 9, 200, 6), row('far off', 0, 40, 15), row('tiny', 0, 10, 12),
    row('badly titled', 3, 800, 2),
];

test('the click rate of this site\'s own best positions sets the target, and is not guessed when there is too little data', () => {
    const own = curve(site);
    expect(own[0].ctr).toBeCloseTo(453 / 2300, 5);
    const found = opportunities(site);
    expect(found.striking.map((r) => r.key)).toEqual(['almost there', 'close call']);
    expect(found.striking[0].extraClicks).toBe(Math.round(900 * (found.curve[0].ctr - 4 / 900)));
    expect(opportunities([row('only one', 1, 60, 8)]).striking[0].extraClicks).toBeNull();
});

test('a query that ranks well but is rarely clicked is flagged against its own bucket', () => {
    const { lowCtr } = opportunities(site);
    // 'almost there' sits in a bucket whose own rate is higher than its rate, so it is flagged too.
    expect(lowCtr.map((r) => r.key)).toEqual(['almost there', 'badly titled']);
    expect(lowCtr[1].typical).toBeCloseTo(453 / 2300, 5);
});
