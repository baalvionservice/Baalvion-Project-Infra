'use strict';
// The official posting APIs of each platform, behind one shape:
//   enabled()                      are the keys set?
//   authUrl(state, redirect)       where to send the creator
//   connect(code, redirect)        -> { externalId, title, url, tokens }
//   open(tokens)                   -> a session for one account (may return renewed tokens)
//   publish(session, video)        video = { file, title, description, aiContent, privacy } -> { apiId, url }
//   views(session, posts)          posts = [{ id, api_id }] -> Map(post id -> { views, url?, apiId? })
//   revoke(tokens)
// Each needs that platform's app review before real creators can use it.
const fs = require('fs');
const config = require('../config');
const { fail } = require('../lib/core');

const TIMEOUT = 10 * 60_000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pause = () => wait(config.production ? 5000 : 50);

async function call(name, url, options = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), ...options });
  const json = await res.json().catch(() => ({}));
  // TikTok answers 200 with an error code inside.
  const inner = name === 'TikTok' && json.error?.code && json.error.code !== 'ok';
  if (!res.ok || inner) {
    const reason = json.error_description || json.error?.message || json.error?.code || `answered ${res.status}`;
    fail(502, name.toUpperCase(), `${name}: ${reason}`);
  }
  return { json, res };
}
const form = (fields) => new URLSearchParams(fields);
const bearer = (access) => ({ Authorization: `Bearer ${access}` });

// ---- YouTube ----
const google = (url, options) => call('YouTube', url, options);
const googleToken = async (params) => (await google(config.google.tokenUrl, {
  method: 'POST', body: form({ client_id: config.google.clientId, client_secret: config.google.clientSecret, ...params }),
})).json;

const youtube = {
  label: 'YouTube',
  enabled: () => Boolean(config.google.clientId && config.google.clientSecret),
  authUrl(state, redirect) {
    const url = new URL(config.google.authUrl);
    url.search = form({
      client_id: config.google.clientId, redirect_uri: redirect, response_type: 'code', access_type: 'offline', prompt: 'consent', state,
      scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
    }).toString();
    return url.toString();
  },
  async connect(code, redirect) {
    const tokens = await googleToken({ code, grant_type: 'authorization_code', redirect_uri: redirect });
    if (!tokens.refresh_token) fail(400, 'NO_OFFLINE', 'Google did not allow ongoing access. Try connecting again.');
    const { json } = await google(`${config.google.apiBase}/youtube/v3/channels?part=snippet&mine=true`, { headers: bearer(tokens.access_token) });
    const channel = json.items?.[0];
    if (!channel) fail(400, 'NO_CHANNEL', 'That Google account has no YouTube channel');
    return { externalId: channel.id, title: channel.snippet.title, url: `https://www.youtube.com/channel/${channel.id}`, tokens: { refresh_token: tokens.refresh_token } };
  },
  async open(tokens) {
    return { access: (await googleToken({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token })).access_token };
  },
  async publish({ access }, video) {
    const file = fs.readFileSync(video.file);
    const session = await google(`${config.google.apiBase}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,paidProductPlacementDetails`, {
      method: 'POST',
      headers: { ...bearer(access), 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(file.length) },
      body: JSON.stringify({
        snippet: { title: video.title.slice(0, 100), description: video.description },
        status: { privacyStatus: config.google.privacy, selfDeclaredMadeForKids: false, containsSyntheticMedia: video.aiContent },
        paidProductPlacementDetails: { hasPaidProductPlacement: true },
      }),
    });
    const location = session.res.headers.get('location');
    if (!location) fail(502, 'YOUTUBE', 'YouTube did not start the upload');
    const { json } = await google(location, { method: 'PUT', headers: { ...bearer(access), 'Content-Type': 'video/mp4' }, body: file });
    if (!json.id) fail(502, 'YOUTUBE', 'YouTube did not confirm the upload');
    return { apiId: json.id, url: `https://youtu.be/${json.id}` };
  },
  async views({ access }, posts) {
    const found = new Map();
    for (let i = 0; i < posts.length; i += 50) {
      const chunk = posts.slice(i, i + 50);
      const ids = chunk.map((p) => p.api_id).join(',');
      const { json } = await google(`${config.google.apiBase}/youtube/v3/videos?part=statistics&id=${encodeURIComponent(ids)}`, { headers: bearer(access) });
      for (const item of json.items ?? []) {
        const post = chunk.find((p) => p.api_id === item.id);
        const stats = item.statistics ?? {};
        const optional = (v) => (v == null ? null : Number(v));
        if (post) found.set(post.id, { views: Number(stats.viewCount), likes: optional(stats.likeCount), comments: optional(stats.commentCount) });
      }
    }
    return found;
  },
  async revoke(tokens) {
    await fetch(config.google.revokeUrl, { method: 'POST', body: form({ token: tokens.refresh_token }) });
  },
};

// ---- Meta: Facebook Pages and Instagram professional accounts ----
const graph = (path) => `${config.meta.graphBase}/${config.meta.version}${path}`;
const meta = (url, options) => call('Meta', url, options);
const graphGet = async (path, token, fields = {}) => (await meta(`${graph(path)}?${form({ ...fields, access_token: token })}`)).json;
const graphPost = async (path, token, fields) => (await meta(graph(path), { method: 'POST', body: form({ ...fields, access_token: token }) })).json;

const metaEnabled = () => Boolean(config.meta.appId && config.meta.appSecret);
const metaAuthUrl = (scope) => (state, redirect) => {
  const url = new URL(`${config.meta.dialogUrl}/${config.meta.version}/dialog/oauth`);
  url.search = form({ client_id: config.meta.appId, redirect_uri: redirect, response_type: 'code', scope, state }).toString();
  return url.toString();
};
/** Every Page the person manages, with its token and linked Instagram account. */
async function metaPages(code, redirect) {
  const app = { client_id: config.meta.appId, client_secret: config.meta.appSecret };
  const short = (await meta(`${graph('/oauth/access_token')}?${form({ ...app, redirect_uri: redirect, code })}`)).json;
  const long = (await meta(`${graph('/oauth/access_token')}?${form({ ...app, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token })}`)).json;
  const list = await graphGet('/me/accounts', long.access_token, { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '50' });
  return list.data ?? [];
}
const metaOpen = async (tokens) => tokens;
const metaRevoke = async (tokens) => {
  await fetch(`${graph('/me/permissions')}?${form({ access_token: tokens.page_token })}`, { method: 'DELETE' });
};

const facebook = {
  label: 'Facebook',
  enabled: metaEnabled,
  authUrl: metaAuthUrl('pages_show_list,pages_read_engagement,pages_manage_posts,read_insights'),
  async connect(code, redirect) {
    const all = await metaPages(code, redirect);
    const page = all[0];
    if (!page) fail(400, 'NO_PAGE', 'Facebook posting needs a Page you manage. Personal profiles are not allowed.');
    const pages = all.map((p) => ({ id: p.id, name: p.name, access_token: p.access_token }));
    return { externalId: page.id, title: page.name, url: `https://www.facebook.com/${page.id}`, tokens: { page_id: page.id, page_token: page.access_token, pages } };
  },
  open: metaOpen,
  async publish(session, video) {
    const body = new FormData();
    body.set('access_token', session.page_token);
    body.set('title', video.title);
    body.set('description', video.description);
    body.set('source', new Blob([fs.readFileSync(video.file)], { type: 'video/mp4' }), 'video.mp4');
    const { json } = await meta(graph(`/${session.page_id}/videos`), { method: 'POST', body });
    if (!json.id) fail(502, 'META', 'Facebook did not confirm the upload');
    const info = await graphGet(`/${json.id}`, session.page_token, { fields: 'permalink_url' }).catch(() => ({}));
    const link = info.permalink_url || `/${session.page_id}/videos/${json.id}`;
    return { apiId: json.id, url: link.startsWith('/') ? `https://www.facebook.com${link}` : link };
  },
  async views(session, posts) {
    const found = new Map();
    for (const post of posts) {
      // A post made on a Page that is no longer chosen cannot be read; the others still can.
      const info = await graphGet(`/${post.api_id}`, session.page_token, { fields: 'views' }).catch(() => null);
      if (info) found.set(post.id, { views: Number(info.views) });
    }
    return found;
  },
  revoke: metaRevoke,
};

const instagram = {
  label: 'Instagram',
  enabled: metaEnabled,
  authUrl: metaAuthUrl('instagram_basic,instagram_content_publish,instagram_manage_insights,pages_show_list,pages_read_engagement,business_management'),
  async connect(code, redirect) {
    const page = (await metaPages(code, redirect)).find((p) => p.instagram_business_account);
    if (!page) fail(400, 'NO_INSTAGRAM', 'Instagram posting needs a Business or Creator account linked to a Facebook Page.');
    const ig = page.instagram_business_account;
    return { externalId: ig.id, title: `@${ig.username}`, url: `https://www.instagram.com/${ig.username}`, tokens: { ig_id: ig.id, page_token: page.access_token } };
  },
  open: metaOpen,
  async publish(session, video) {
    const file = fs.readFileSync(video.file);
    const container = await graphPost(`/${session.ig_id}/media`, session.page_token, { media_type: 'REELS', upload_type: 'resumable', caption: video.description });
    if (!container.id || !container.uri) fail(502, 'META', 'Instagram did not start the upload');
    await meta(container.uri, {
      method: 'POST', body: file,
      headers: { Authorization: `OAuth ${session.page_token}`, offset: '0', file_size: String(file.length) },
    });
    for (let i = 0; ; i += 1) {
      const state = await graphGet(`/${container.id}`, session.page_token, { fields: 'status_code' });
      if (state.status_code === 'FINISHED') break;
      if (state.status_code === 'ERROR' || state.status_code === 'EXPIRED' || i >= 60) fail(502, 'META', 'Instagram could not process the video');
      await pause();
    }
    const media = await graphPost(`/${session.ig_id}/media_publish`, session.page_token, { creation_id: container.id });
    if (!media.id) fail(502, 'META', 'Instagram did not confirm the post');
    const info = await graphGet(`/${media.id}`, session.page_token, { fields: 'permalink' }).catch(() => ({}));
    return { apiId: media.id, url: info.permalink || 'https://www.instagram.com/' };
  },
  async views(session, posts) {
    const found = new Map();
    for (const post of posts) {
      const info = await graphGet(`/${post.api_id}/insights`, session.page_token, { metric: 'views,likes,comments' });
      const value = (name) => info.data?.find((m) => m.name === name)?.values?.[0]?.value;
      const optional = (v) => (v == null ? null : Number(v));
      found.set(post.id, { views: Number(value('views') ?? info.data?.[0]?.values?.[0]?.value), likes: optional(value('likes')), comments: optional(value('comments')) });
    }
    return found;
  },
  revoke: metaRevoke,
};

// ---- TikTok ----
// TikTok's rules require the creator to choose who can see each post, so this platform is
// never part of the staff one-click publish.
const tt = (path, options) => call('TikTok', `${config.tiktok.apiBase}${path}`, options);
const ttPost = async (path, access, body) => (await tt(path, {
  method: 'POST', headers: { ...bearer(access), 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body),
})).json.data ?? {};
const ttToken = async (params) => (await tt('/v2/oauth/token/', {
  method: 'POST', body: form({ client_key: config.tiktok.clientKey, client_secret: config.tiktok.clientSecret, ...params }),
})).json;
const CHUNK = 10 * 1048576;

const tiktok = {
  label: 'TikTok',
  enabled: () => Boolean(config.tiktok.clientKey && config.tiktok.clientSecret),
  authUrl(state, redirect) {
    const url = new URL(config.tiktok.authUrl);
    url.search = form({ client_key: config.tiktok.clientKey, redirect_uri: redirect, response_type: 'code', scope: 'user.info.basic,video.publish,video.list', state }).toString();
    return url.toString();
  },
  async connect(code, redirect) {
    const tokens = await ttToken({ code, grant_type: 'authorization_code', redirect_uri: redirect });
    if (!tokens.refresh_token || !tokens.open_id) fail(502, 'TIKTOK', 'TikTok did not allow access');
    const { json } = await tt('/v2/user/info/?fields=open_id,display_name', { headers: bearer(tokens.access_token) });
    return { externalId: tokens.open_id, title: json.data?.user?.display_name || 'TikTok account', url: `https://www.tiktok.com/@${tokens.open_id}`, tokens: { refresh_token: tokens.refresh_token } };
  },
  async open(tokens) {
    const fresh = await ttToken({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token });
    return { access: fresh.access_token, renewed: { refresh_token: fresh.refresh_token || tokens.refresh_token } };
  },
  async options({ access }) {
    const info = await ttPost('/v2/post/publish/creator_info/query/', access, {});
    // Paid content may not be private.
    return { nickname: info.creator_nickname, privacy: (info.privacy_level_options ?? []).filter((p) => p !== 'SELF_ONLY') };
  },
  async publish(session, video) {
    const { privacy: allowed } = await tiktok.options(session);
    if (!allowed.includes(video.privacy)) fail(400, 'PRIVACY', 'Choose who can see this post');
    const file = fs.readFileSync(video.file);
    const chunk = file.length < CHUNK ? file.length : CHUNK;
    const chunks = Math.max(1, Math.floor(file.length / chunk));
    const start = await ttPost('/v2/post/publish/video/init/', session.access, {
      post_info: { title: video.description.slice(0, 2200), privacy_level: video.privacy, brand_content_toggle: true, is_aigc: video.aiContent },
      source_info: { source: 'FILE_UPLOAD', video_size: file.length, chunk_size: chunk, total_chunk_count: chunks },
    });
    if (!start.upload_url || !start.publish_id) fail(502, 'TIKTOK', 'TikTok did not start the upload');
    for (let i = 0; i < chunks; i += 1) {
      const from = i * chunk;
      const to = i === chunks - 1 ? file.length : from + chunk; // the last piece carries the remainder
      const res = await fetch(start.upload_url, {
        method: 'PUT', body: file.subarray(from, to), signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${from}-${to - 1}/${file.length}` },
      });
      if (!res.ok) fail(502, 'TIKTOK', `TikTok upload answered ${res.status}`);
    }
    for (let i = 0; ; i += 1) {
      const state = await ttPost('/v2/post/publish/status/fetch/', session.access, { publish_id: start.publish_id });
      const id = state.publicaly_available_post_id?.[0]; // TikTok's own spelling
      if (state.status === 'PUBLISH_COMPLETE' && id) return { apiId: String(id), url: `https://www.tiktok.com/video/${id}` };
      if (state.status === 'FAILED') fail(502, 'TIKTOK', `TikTok refused the video: ${state.fail_reason || 'no reason given'}`);
      // Posted but still in TikTok's review: the public id comes later.
      if (i >= 60 || state.status === 'PUBLISH_COMPLETE') return { apiId: start.publish_id, url: 'https://www.tiktok.com/' };
      await pause();
    }
  },
  async views(session, posts) {
    const found = new Map();
    for (const post of posts) {
      let id = post.api_id;
      let url;
      if (!/^\d+$/.test(id)) {
        const state = await ttPost('/v2/post/publish/status/fetch/', session.access, { publish_id: id });
        if (!state.publicaly_available_post_id?.[0]) continue;
        id = String(state.publicaly_available_post_id[0]);
        url = `https://www.tiktok.com/video/${id}`;
      }
      const data = await ttPost('/v2/video/query/?fields=id,view_count,like_count,comment_count', session.access, { filters: { video_ids: [id] } });
      const video = data.videos?.[0];
      const optional = (v) => (v == null ? null : Number(v));
      if (video) found.set(post.id, { views: Number(video.view_count), likes: optional(video.like_count), comments: optional(video.comment_count), url, apiId: id });
    }
    return found;
  },
  async revoke(tokens) {
    const { access } = await tiktok.open(tokens);
    await fetch(`${config.tiktok.apiBase}/v2/oauth/revoke/`, { method: 'POST', body: form({ client_key: config.tiktok.clientKey, client_secret: config.tiktok.clientSecret, token: access }) });
  },
};

module.exports = { youtube, instagram, facebook, tiktok };
