// Plain values, so pages rendered on the server can use them as well as the charts.
import type { Severity } from './types';

export const STATUS: Record<Severity | 'good', string> = { good: '#0ca30c', critical: '#d03b3b', high: '#ec835a', medium: '#fab219', low: '#9aa1b3' };

export const verdict = (score: number) => (score >= 90 ? { word: 'Good', colour: STATUS.good } : score >= 70 ? { word: 'Needs work', colour: STATUS.medium } : { word: 'Poor', colour: STATUS.critical });
