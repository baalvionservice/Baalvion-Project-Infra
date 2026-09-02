'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsvString, CsvRowAssembler } = require('../../service/directory/adapters/csvParser');

test('parses a simple CSV', () => {
    assert.deepEqual(parseCsvString('a,b,c\n1,2,3'), [['a', 'b', 'c'], ['1', '2', '3']]);
});

test('quoted fields may contain the delimiter', () => {
    const rows = parseCsvString('name,address\n"Joe, Inc.","1 High St, Suite 2"');
    assert.deepEqual(rows[1], ['Joe, Inc.', '1 High St, Suite 2']);
});

test('doubled quotes are an escaped quote', () => {
    const rows = parseCsvString('name\n"He said ""hello"""');
    assert.deepEqual(rows[1], ['He said "hello"']);
});

test('quoted fields may contain newlines', () => {
    // The reason this parser is a character state machine and not a line splitter: a
    // multi-line address field would otherwise be silently torn into two broken rows.
    const rows = parseCsvString('name,address\n"Acme","Line 1\nLine 2"\n"Beta","x"');
    assert.equal(rows.length, 3);
    assert.equal(rows[1][1], 'Line 1\nLine 2');
    assert.equal(rows[2][0], 'Beta');
});

test('CRLF line endings are handled', () => {
    const rows = parseCsvString('a,b\r\n1,2\r\n');
    assert.deepEqual(rows, [['a', 'b'], ['1', '2']]);
});

test('empty values are preserved as empty strings', () => {
    assert.deepEqual(parseCsvString('a,b,c\n1,,3')[1], ['1', '', '3']);
    assert.deepEqual(parseCsvString('a,b\n,')[1], ['', '']);
});

test('a UTF-8 BOM is stripped only at the start of the file', () => {
    const rows = parseCsvString('﻿name,city\nAcme,Paris');
    assert.equal(rows[0][0], 'name', 'BOM should not survive into the first header');
});

test('a custom delimiter is honoured', () => {
    assert.deepEqual(parseCsvString('a;b\n1;2', { delimiter: ';' })[1], ['1', '2']);
    assert.deepEqual(parseCsvString('a\tb\n1\t2', { delimiter: '\t' })[1], ['1', '2']);
});

test('the final row is emitted without a trailing newline', () => {
    assert.deepEqual(parseCsvString('a,b\n1,2')[1], ['1', '2']);
});

test('UTF-8 content survives intact', () => {
    const rows = parseCsvString('name,city\nCafé Münchén,Zürich\n東京カフェ,東京');
    assert.equal(rows[1][0], 'Café Münchén');
    assert.equal(rows[2][0], '東京カフェ');
});

test('an unterminated quoted field is reported, not silently truncated', () => {
    const assembler = new CsvRowAssembler();
    assembler.push('name\n"never closed');
    assert.throws(() => assembler.end(), /unterminated quoted field/);
});

test('parsing is chunk-boundary independent', () => {
    // Feeding the same document one character at a time must produce the identical result —
    // this is what guarantees a 64KB stream boundary cannot corrupt a field.
    const doc = 'name,address\n"Joe, Inc.","1 High St\nSuite 2"\nBeta,"x""y"';
    const whole = parseCsvString(doc);

    const assembler = new CsvRowAssembler();
    const rows = [];
    for (const ch of doc) rows.push(...assembler.push(ch));
    rows.push(...assembler.end());

    assert.deepEqual(rows, whole);
});
