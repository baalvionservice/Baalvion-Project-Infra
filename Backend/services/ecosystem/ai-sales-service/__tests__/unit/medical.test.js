'use strict';
const medical = require('../../domain/medical');
const { briefFor } = require('../../domain/agentTools');

const india = { industry: 'healthcare', defaultCallingCode: '91' };

test('hears warning words in English, Hindi and Hinglish', () => {
    const urgent = [
        'I have chest pain', 'he cannot breathe', 'severe tooth pain since night', 'I am pregnant and there is bleeding', 'my water broke',
        'सीने में दर्द हो रहा है', 'साँस नहीं आ रही', 'बच्चा हिल नहीं रहा', 'mujhe saans nahi aa rahi', 'bahut khoon aa raha hai', 'woh behosh ho gaya',
    ];
    for (const line of urgent) expect([line, medical.warningIn([line])]).toEqual([line, 'emergency']);
    for (const line of ['I want to die', 'आत्महत्या', 'main marna chahti hoon']) expect(medical.warningIn([line])).toBe('self_harm');
});

test('leaves ordinary requests alone', () => {
    for (const line of ['cleaning please', 'my gums bleed a little when I brush', 'check-up for my baby', 'दांत साफ करवाना है', 'appointment chahiye', 'what is the fee']) {
        expect([line, medical.warningIn([line])]).toEqual([line, null]);
    }
});

test('notices a request to learn an unborn baby’s sex where that is against the law', () => {
    for (const line of ['scan to know boy or girl', 'ladka ya ladki pata karna hai', 'लड़का है या लड़की', 'gender test']) expect(medical.asksSex(india, [line])).toBe(true);
    expect(medical.asksSex(india, ['anomaly scan'])).toBe(false);
    expect(medical.asksSex({ ...india, defaultCallingCode: '44' }, ['boy or girl'])).toBe(false);
});

test('matches a patient by name, not by title', () => {
    expect(medical.sameName('meena', 'Mrs Meena Shah')).toBe(true);
    expect(medical.sameName('मीना', 'मीना शाह')).toBe(true);
    expect(medical.sameName('Mrs Rita', 'Mrs Meena Shah')).toBe(false);
    expect(medical.sameName('', 'Meena')).toBe(false);
});

test('adds the medical rules and the right emergency number to medical calls only', () => {
    for (const industry of ['dental', 'healthcare']) expect(briefFor(industry, '91')).toContain('emergency number here is 112');
    expect(briefFor('healthcare', '44')).toContain('emergency number here is 999');
    expect(briefFor('healthcare', '999999')).toContain('local emergency number');
    expect(briefFor('real_estate', '91')).not.toContain('diagnose');
});
