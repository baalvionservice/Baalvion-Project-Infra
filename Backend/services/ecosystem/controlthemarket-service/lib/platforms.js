'use strict';
// Reads the video id out of a post link, so the same video cannot be claimed twice by
// sharing it under a different link. No platform API is called: none is approved yet.

const RULES = {
  youtube: [/^(?:www\.|m\.)?youtube\.com$/, /^youtu\.be$/],
  instagram: [/^(?:www\.)?instagram\.com$/],
  facebook: [/^(?:www\.|m\.|web\.)?facebook\.com$/, /^fb\.watch$/],
  tiktok: [/^(?:www\.|m\.|vm\.)?tiktok\.com$/],
};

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
  if (platform === 'tiktok') return match(/\/video\/(\d+)$/) || (host === 'vm.tiktok.com' ? match(/^\/(\w+)$/) : null);
  if (host === 'fb.watch') return match(/^\/([\w-]+)$/);
  return url.searchParams.get('v') || match(/\/(?:videos|reel|reels)\/(?:[^/]+\/)?(\d+)$/);
}

module.exports = { postId, PLATFORMS: Object.keys(RULES) };
