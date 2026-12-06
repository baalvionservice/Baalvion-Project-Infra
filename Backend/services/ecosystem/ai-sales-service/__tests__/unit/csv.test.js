'use strict';
const { parseCsv, CsvError } = require('../../domain/csv');

describe('parseCsv', () => {
    test('reads quoted commas, quotes and line breaks', () => {
        const { headers, rows } = parseCsv('﻿name,notes\r\n"Rao, A","said ""later""\nin May"\r\n\r\n');
        expect(headers).toEqual(['name', 'notes']);
        expect(rows).toEqual([['Rao, A', 'said "later"\nin May']]);
    });

    test.each([[';'], ['\t']])('detects the %j delimiter', (d) => {
        expect(parseCsv(`name${d}phone\nA${d}9876543210`).rows).toEqual([['A', '9876543210']]);
    });

    test('keeps a last line with no newline', () => {
        expect(parseCsv('a,b\n1,').rows).toEqual([['1', '']]);
    });

    test.each([[''], ['a,b\n"open,1']])('refuses %j', (input) => {
        expect(() => parseCsv(input)).toThrow(CsvError);
    });
});
