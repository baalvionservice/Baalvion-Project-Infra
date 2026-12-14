'use strict';
// Looks at a post's view counts for things worth a second look. These are starting limits, not
// proof of anything: a person always decides.

const count = (n) => n.toLocaleString('en-IN');

/**
 * `history` is the post's view reports, oldest first: { views, likes, comments, source, taken_at }.
 * Returns [{ rule, detail }] for the newest report.
 */
function signals(history) {
  const latest = history.at(-1);
  if (!latest) return [];
  const found = [];
  const platform = history.filter((s) => s.source !== 'creator_evidence');
  const before = history.at(-2);

  if (before) {
    const gained = latest.views - before.views;
    const hours = (latest.taken_at - before.taken_at) / 3_600_000;
    if (hours <= 6 && gained >= 100_000 && latest.views >= before.views * 10) {
      found.push({ rule: 'sudden_jump', detail: `Views went from ${count(before.views)} to ${count(latest.views)} within ${Math.max(1, Math.ceil(hours))} hour(s)` });
    }
    if (before.views - latest.views >= 1000 && latest.views < before.views * 0.95) {
      found.push({ rule: 'views_removed', detail: `Views fell from ${count(before.views)} to ${count(latest.views)}` });
    }
  }
  if (latest.likes != null && latest.views >= 10_000) {
    const reactions = latest.likes + (latest.comments ?? 0);
    if (reactions < latest.views * 0.001) found.push({ rule: 'few_reactions', detail: `${count(latest.views)} views but only ${count(reactions)} likes and comments` });
  }
  const read = platform.at(-1);
  if (latest.source === 'creator_evidence' && read && latest.views > read.views * 1.2 && latest.views - read.views >= 1000) {
    found.push({ rule: 'more_than_platform', detail: `Typed ${count(latest.views)}, but the platform last showed ${count(read.views)}` });
  }
  return found;
}

module.exports = { signals };
