// LOCAL TEST ONLY: a pretend YouTube Data API on 3393 so the explorer can answer without the internet.
const http = require('http');
const KEY = 'test-key-123';
const day = 86400000;
const chan = (id) => `UC${String(id).replace(/\D/g, '').padStart(22, '0').slice(-22)}`;
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.searchParams.get('key') !== KEY) return send(403, { error: { errors: [{ reason: 'keyInvalid' }] } });
  const path = url.pathname.replace(/^\//, '');
  const q = url.searchParams;
  if (path === 'search') return send(200, { items: Array.from({ length: 20 }, (_, i) => ({ id: { videoId: `s${i + 1}` } })) });
  if (path === 'videos') {
    const ids = (q.get('id') || '').split(',').filter(Boolean);
    return send(200, { items: ids.map((id, i) => ({ id, snippet: { title: `Demo result ${id} for ${i % 2 ? 'budget' : 'cheap'} travel`, description: 'demo #travel #budget', channelId: chan(i % 7 + 1), channelTitle: `Demo Channel ${i % 7 + 1}`, publishedAt: new Date(Date.now() - (i + 2) * 9 * day).toISOString(), tags: ['travel', 'budget'] },
      statistics: { viewCount: String(i < 6 ? 800 + i * 300 : 40000 + i * 5000), likeCount: '40', commentCount: '5' }, contentDetails: { duration: 'PT9M' } })) });
  }
  if (path === 'channels') {
    const ids = (q.get('id') || '').split(',').filter(Boolean);
    return send(200, { items: ids.map((id, i) => ({ id, snippet: { title: `Demo Channel ${i + 1}`, customUrl: `@demo${i + 1}`, country: 'US' }, statistics: { subscriberCount: String(i % 7 < 4 ? 3000 + i * 400 : 600000), viewCount: '100000', videoCount: '40' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } })) });
  }
  return send(404, {});
}).listen(3393, '127.0.0.1', () => console.log('fake YouTube on 3393'));
