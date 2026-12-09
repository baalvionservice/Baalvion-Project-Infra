'use strict';
const { rank, effortOf } = require('../../service/actions');

const group = (checkId, severity, count, urls = []) => ({ checkId, severity, count, urls, message: 'm' });

test('serious, widespread and easy fixes come first', () => {
    const order = rank([group('deep-dom', 'low', 2), group('missing-title', 'high', 40), group('thin-content', 'medium', 3), group('noindex', 'critical', 1)]).map((r) => r.checkId);
    expect(order).toEqual(['missing-title', 'noindex', 'thin-content', 'deep-dom']);
});

test('where Search Console is connected, pages people arrive on weigh more', () => {
    const clicks = new Map([['https://a.example/busy', 900]]);
    const [first] = rank([group('missing-meta-description', 'medium', 5, ['https://a.example/quiet']), group('images-missing-alt', 'medium', 5, ['https://a.example/busy/'])], clicks);
    expect(first.checkId).toBe('images-missing-alt');
    expect(first.arrivals).toBe(900);
    expect(rank([group('noindex', 'high', 1)])[0].arrivals).toBeNull();
});

test('effort is a plain table and unknown fixes count as medium', () => {
    expect([effortOf('missing-title'), effortOf('deep-dom'), effortOf('something-new')]).toEqual(['easy', 'hard', 'medium']);
});
