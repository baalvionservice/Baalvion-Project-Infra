'use strict';
// Deletes the video files of campaigns that are over. Only closed ones, and only when a number of
// days to keep them is set. The records stay.
const fs = require('fs');
const config = require('../config');
const { q } = require('../lib/core');
const { mediaPath } = require('./versions');

const CLOSED = "SELECT id FROM ctmarket.campaigns WHERE status IN ('settled','rejected','cancelled') AND ends_at < now() - make_interval(days => $1)";

async function run(days = config.mediaKeepDays) {
  if (!(days > 0)) return { removed: 0 };
  const versions = await q(`SELECT id, file FROM ctmarket.versions WHERE file IS NOT NULL AND campaign_id IN (${CLOSED})`, [days]);
  const videos = await q(`SELECT id, file FROM ctmarket.videos WHERE removed_at IS NULL AND campaign_id IN (${CLOSED})`, [days]);
  for (const row of versions) {
    fs.rmSync(mediaPath(row.file), { force: true });
    await q('UPDATE ctmarket.versions SET file=NULL WHERE id=$1', [row.id]);
  }
  for (const row of videos) {
    fs.rmSync(mediaPath(row.file), { force: true });
    await q('UPDATE ctmarket.videos SET removed_at=now() WHERE id=$1', [row.id]);
  }
  return { removed: versions.length + videos.length };
}

function startWorker() {
  if (!(config.mediaKeepDays > 0)) return () => {};
  const once = () => run().catch((err) => console.error(`video cleanup failed: ${err.message}`));
  once();
  const timer = setInterval(once, 86_400_000);
  timer.unref();
  return () => clearInterval(timer);
}

module.exports = { run, startWorker };
