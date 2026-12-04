'use strict';
const knowledge = require('../../domain/knowledge');

describe('splitting a document into passages', () => {
    test('keeps each part under its heading', () => {
        const passages = knowledge.split('Clinic', '# Timings\nMonday to Saturday, 10 to 7.\n\nAddress:\n12 Sample Road, Pune.');
        expect(passages).toEqual([
            { heading: 'Clinic: Timings', body: 'Monday to Saturday, 10 to 7.' },
            { heading: 'Clinic: Address', body: '12 Sample Road, Pune.' },
        ]);
    });

    test('cuts long text after sentences and loses none of it', () => {
        const text = Array.from({ length: 60 }, (_, i) => `This is sentence number ${i} about treatment.`).join(' ');
        const passages = knowledge.split('Long', text);
        expect(passages.length).toBeGreaterThan(2);
        expect(passages.every((p) => p.body.length <= knowledge.PASSAGE_CHARS && p.body.endsWith('.'))).toBe(true);
        expect(passages.map((p) => p.body).join(' ')).toBe(text);
    });

    test('ignores headings with nothing under them', () => {
        expect(knowledge.split('Outline', '# Timings\n\n# Prices\n')).toEqual([]);
    });

    test('gives every table row its column names', () => {
        expect(knowledge.readable({ format: 'table', content: 'Treatment,Price,Note\nCleaning,1200,\nFilling,1500,per tooth' }))
            .toBe('Treatment: Cleaning; Price: 1200\n\nTreatment: Filling; Price: 1500; Note: per tooth');
    });
});

describe('reading a question', () => {
    test('drops filler words and knows other ways of asking', () => {
        const [first, second] = knowledge.terms('What is the fee for a cleaning?');
        expect(first).toContain('price');
        expect(second).toEqual(['cleaning']);
    });

    test('has nothing to look for in a greeting', () => {
        expect(knowledge.terms('hello, can you tell me?')).toEqual([]);
    });
});

describe('what is handed over at the start of a call', () => {
    const doc = (title, length) => ({ title, format: 'text', content: 'x'.repeat(length) });

    test('includes whole documents only and says when some were left out', () => {
        const result = knowledge.forCall([doc('A', 100), doc('B', 500), doc('C', 100)], 300);
        expect(result).toMatchObject({ included: 2, left: 1 });
        expect(result.text).toContain('### C');
        expect(result.text).not.toContain('### B');
        expect(result.text).toContain('more than is shown here');
    });

    test('is empty for an empty library', () => {
        expect(knowledge.forCall([])).toEqual({ text: '', included: 0, left: 0 });
    });
});
