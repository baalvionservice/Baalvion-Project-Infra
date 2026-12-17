'use strict';
// Reads the video id out of a post link, so the same video cannot be claimed twice by
// sharing it under a different link. No platform API is called: none is approved yet.

const RULES = {
  youtube: [/^(?:www\.|m\.)?youtube\.com$/, /^youtu\.be$/],
  instagram: [/^(?:www\.)?instagram\.com$/],
  facebook: [/^(?:www\.|m\.|web\.)?facebook\.com$/, /^fb\.watch$/],
  tiktok: [/^(?:www\.|m\.|vm\.)?tiktok\.com$/],
};

/** One spelling for a profile link, so the same account cannot be claimed twice. Null when it is not a profile there. */
// A bare username, with or without "@", is turned into the profile address.
const PROFILE = { instagram: 'instagram.com/', youtube: 'youtube.com/@', facebook: 'facebook.com/', tiktok: 'tiktok.com/@' };
function profileUrl(platform, input) {
  const typed = input.trim();
  const bare = /^@?[A-Za-z0-9_.-]{2,30}$/.test(typed) && !/\.(com|be|watch|in|net|org)$/i.test(typed);
  const link = bare && PROFILE[platform] ? PROFILE[platform] + typed.replace(/^@/, '') : typed;
  let url;
  // People often paste "instagram.com/name" without the https:// in front.
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(link.trim()) ? link.trim() : `https://${link.trim()}`); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (!RULES[platform]?.some((r) => r.test(host)) || ['youtu.be', 'fb.watch', 'vm.tiktok.com'].includes(host)) return null;
  const path = url.pathname.replace(/\/+$/, '');
  if (!path) return null;
  const id = path === '/profile.php' ? url.searchParams.get('id') : null;
  return `https://www.${host.replace(/^(www|m|web)\./, '')}${path}${id ? `?id=${encodeURIComponent(id)}` : ''}`;
}

function postId(platform, link) {
  let url;
  try { url = new URL(link); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  if (!RULES[platform]?.some((r) => r.test(host))) return null;
  const path = url.pathname.replace(/\/+$/, '');
  const match = (re) => path.match(re)?.[1] ?? null;
  if (platform === 'youtube') {
    const v = host === 'youtu.be' ? match(/^\/([\w-]{6,})$/) : url.searchParams.get('v') || match(/^\/(?:shorts|live|embed)\/([\w-]{6,})$/);
    return /^[\w-]{6,}$/.test(v || '') ? v : null;
  }
  if (platform === 'instagram') return match(/^\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]+)$/);
  if (platform === 'tiktok') return match(/\/video\/(\d+)$/);
  if (host === 'fb.watch') return null;
  return url.searchParams.get('v') || match(/\/(?:videos|reel|reels)\/(?:[^/]+\/)?(\d+)$/);
}

module.exports = { postId, profileUrl, PLATFORMS: Object.keys(RULES) };
