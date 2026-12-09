'use strict';
// LOCAL STAGING RIG ONLY (see verify.js). Two stand-ins, so nothing leaves the machine:
//   :4566  a stand-in for the Amazon SES v2 SendEmail API. The real @baalvion/email package and the
//          real AWS SDK talk to it (AWS_ENDPOINT_URL_SESV2). It proves our request, not AWS: no
//          signature check, no verified senders, no delivery.
//   :4318  a stand-in OpenTelemetry collector that keeps every exported byte for inspection.
//   :8080  control: GET /sent, GET /telemetry
const http = require('http');

const sent = [];
const telemetry = [];
let seq = 0;

const collect = (req, cb) => {
    const parts = [];
    req.on('data', (c) => parts.push(c));
    req.on('end', () => cb(Buffer.concat(parts)));
};

http.createServer((req, res) => collect(req, (buf) => {
    if (req.method !== 'POST' || !req.url.includes('/outbound-emails')) { res.writeHead(404).end(); return; }
    const messageId = `0100fake${String(++seq).padStart(8, '0')}-000000`;
    sent.push({ messageId, auth: String(req.headers.authorization || '').slice(0, 16), request: JSON.parse(buf.toString('utf8')) });
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ MessageId: messageId }));
})).listen(4566);

http.createServer((req, res) => collect(req, (buf) => {
    telemetry.push({ path: req.url, body: buf.toString('latin1') });
    res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
})).listen(4318);

http.createServer((req, res) => {
    const body = req.url === '/sent' ? sent : req.url === '/telemetry' ? telemetry : null;
    res.writeHead(body ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}).listen(8080);
