'use strict';
const Redis = require('ioredis');
const config = require('./appConfig');

// Mirrors news-service/config/redisClient.js — a connection-string URL and discrete
// host/port/password are mutually exclusive ioredis call shapes, so build whichever the
// config actually provided.
function makeRedis(extraOpts) {
    if (config.redis.url) return new Redis(config.redis.url, extraOpts);
    return new Redis({
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password || undefined,
        ...extraOpts,
    });
}

const redis = makeRedis({ maxRetriesPerRequest: 3, lazyConnect: true });
redis.on('error', (err) => console.error('[imperialpedia-service] Redis error:', err.message));

// BullMQ requires maxRetriesPerRequest: null on its own connections — a shared client with
// retries configured makes blocking commands fail.
function newQueueConnection() {
    return makeRedis({ maxRetriesPerRequest: null, enableReadyCheck: true });
}

module.exports = redis;
module.exports.newQueueConnection = newQueueConnection;
module.exports.makeRedis = makeRedis;
