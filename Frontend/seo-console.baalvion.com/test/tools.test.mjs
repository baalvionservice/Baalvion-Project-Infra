import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarise } from '../src/lib/crawlerLog.ts';
import { problems, snippet } from '../src/lib/localSchema.ts';

const line = (path, status, agent) => `203.0.113.5 - - [05/Dec/2026:10:00:00 +0000] "GET ${path} HTTP/1.1" ${status} 512 "-" "${agent}"`;

test('crawler visits are counted by who claims to be visiting', () => {
  const log = [
    line('/', 200, 'Mozilla/5.0 (compatible; GPTBot/1.3; +https://openai.com/gptbot)'),
    line('/a', 404, 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)'),
    line('/a', 200, 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)'),
    line('/', 200, 'Mozilla/5.0 (Windows NT 10.0) Chrome/130'),
    'not a log line',
  ].join('\n');
  const s = summarise(log);
  assert.equal(s.lines, 5);
  assert.equal(s.understood, 4);
  const by = Object.fromEntries(s.bots.map((b) => [b.token, b]));
  assert.deepEqual([by.GPTBot.visits, by['OAI-SearchBot'].visits, by['OAI-SearchBot'].failed, by.Googlebot.visits], [1, 2, 1, 0]);
  assert.deepEqual(by['OAI-SearchBot'].pages, [['/a', 2]]);
});

const business = { type: 'Bakery', name: 'Rose </script><script>alert(1)</script>', url: 'https://example.com', phone: '', image: '', street: '1 High St', city: 'Pune', region: '', postalCode: '', country: 'IN', latitude: '', longitude: '', hours: 'Mo-Sa 09:00-18:00', profiles: '' };

test('structured data holds only what was given and cannot break out of its tag', () => {
  assert.deepEqual(problems(business), []);
  const out = snippet(business);
  assert.equal(out.split('</script>').length, 2);
  const data = JSON.parse(out.replace(/^<script[^>]*>\n|\n<\/script>$/g, ''));
  assert.equal(data.name, business.name);
  assert.ok(!('telephone' in data) && !('geo' in data) && !('sameAs' in data));
  assert.ok(problems({ ...business, hours: 'weekdays', latitude: '200', longitude: '1', url: 'javascript:alert(1)' }).length >= 3);
});
