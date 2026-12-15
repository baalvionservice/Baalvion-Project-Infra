'use strict';
// Direct offers. Three small routers: the creator's, the brand's and staff's.
const { one, fail, found } = require('../lib/core');
const { router, signedIn, staff, body, id, limit, text, webUrl, z } = require('../lib/http');
const { PLATFORMS } = require('../lib/platforms');
const { requireBrand, requireOwner } = require('../lib/brands');
const offers = require('../services/offers');

const creatorSide = router();
creatorSide.use(limit(1, 240), signedIn);
const me = async (req) => {
  const creator = found(await one('SELECT user_id, status FROM ctmarket.creators WHERE user_id=$1', [req.auth.userId]), 'Creator profile');
  if (creator.status !== 'active') fail(403, 'SUSPENDED', 'Your creator account is suspended');
  return creator;
};

// Brands see a creator only after the creator says yes here.
creatorSide.put('/profile', limit(60, 30), async (req, res) => {
  const input = body({ open: z.boolean(), bio: text(300, 0).default('') }, req);
  await me(req);
  await offers.setOpen(req.auth.userId, input);
  res.json({ open: input.open });
});
creatorSide.get('/', async (req, res) => { await me(req); res.json(await offers.forCreator(req.auth.userId)); });
creatorSide.get('/:id', async (req, res) => {
  await me(req);
  res.json(await offers.detail('o.creator_id=$2', [id(req.params.id), req.auth.userId]));
});
creatorSide.post('/:id/respond', limit(60, 60), async (req, res) => {
  const input = body({ action: z.enum(['accept', 'decline', 'counter']), fee_paise: z.number().int().optional(), note: text(500, 0).optional() }, req);
  await me(req);
  await offers.creatorAnswers(req.auth.userId, id(req.params.id), input);
  res.json({ done: true });
});
creatorSide.post('/:id/deliver', limit(60, 30), async (req, res) => {
  const { url } = body({ url: webUrl }, req);
  await me(req);
  await offers.deliver(req.auth.userId, id(req.params.id), url);
  res.json({ done: true });
});

const brandSide = router();
brandSide.use(limit(1, 240), signedIn);
brandSide.get('/', async (req, res) => res.json(await offers.forBrand((await requireBrand(req)).id)));
brandSide.post('/', limit(60, 30), async (req, res) => {
  // An offer commits money, so it is the owner's to send, like approving a price.
  const brand = await requireOwner(req);
  const input = body({
    handle: text(60), title: text(120, 5), brief: text(2000, 20), platform: z.enum(PLATFORMS), deliverable: text(200, 3),
    disclosure_tag: z.enum(['#Ad', '#Sponsored', 'Paid partnership']).default('#Ad'), deadline: z.coerce.date(),
    fee_paise: z.number().int().min(offers.MIN_FEE_PAISE, 'The fee must be at least Rs 1,000').max(offers.MAX_FEE_PAISE),
  }, req);
  res.status(201).json(await offers.send(brand, req.auth.userId, input));
});
brandSide.get('/:id', async (req, res) => {
  const brand = await requireBrand(req);
  res.json(await offers.detail('o.brand_id=$2', [id(req.params.id), brand.id]));
});
brandSide.post('/:id/respond', limit(60, 60), async (req, res) => {
  const input = body({ action: z.enum(['accept_counter', 'decline_counter', 'withdraw', 'approve', 'changes']), note: text(500, 0).optional() }, req);
  // Agreeing a price, withdrawing and approving payment-bearing work are the owner's.
  const brand = ['changes'].includes(input.action) ? await requireBrand(req) : await requireOwner(req);
  await offers.brandAnswers(brand, req.auth.userId, id(req.params.id), input);
  res.json({ done: true });
});

// Pay an accepted offer by card. The payment page is the gateway's; we only learn the result by its signed message.
brandSide.post('/:id/pay', limit(60, 20), async (req, res) => {
  const brand = await requireOwner(req);
  res.status(201).json(await require('../services/billing').checkoutOffer(req.auth.userId, brand, id(req.params.id)));
});

const directory = router();
directory.use(limit(1, 240), signedIn);
directory.get('/', limit(60, 120), async (req, res) => {
  await requireBrand(req);
  const f = z.object({
    platform: z.enum(PLATFORMS).optional(), category: z.string().trim().max(40).optional(), country: z.string().trim().length(2).toUpperCase().optional(),
    language: z.string().trim().max(40).optional(), find: z.string().trim().max(60).optional(),
  }).safeParse(Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== '')));
  if (!f.success) fail(400, 'INVALID', 'Check the filters');
  res.json({ creators: await offers.directory(f.data), fee_percent: require('../config').offerFeeBps / 100 });
});

const staffSide = router();
staffSide.get('/', staff('finance', 'campaign_manager'), async (req, res) => res.json(await offers.forStaff()));
staffSide.post('/refunds/:id', staff('finance'), async (req, res) => {
  const { decision } = body({ decision: z.enum(['approve', 'reject']) }, req);
  await offers.decideRefund(req.auth.userId, id(req.params.id), decision);
  res.json({ decision });
});
staffSide.get('/:id', staff('finance', 'campaign_manager'), async (req, res) => res.json(await offers.detail('true', [id(req.params.id)], { staff: true })));
staffSide.post('/:id/payment', staff('finance'), async (req, res) => {
  const input = body({ amount_paise: z.number().int().min(1), method: z.enum(['bank', 'upi', 'gateway', 'cheque']), reference: text(100, 4) }, req);
  await offers.recordPayment(req.auth.userId, id(req.params.id), input);
  res.status(201).json({ recorded: true });
});
staffSide.post('/:id/payout', staff('finance'), async (req, res) => res.status(201).json(await offers.prepareOfferPayout(req.auth.userId, id(req.params.id))));
staffSide.post('/:id/cancel', staff('finance', 'campaign_manager'), async (req, res) => {
  const { note } = body({ note: text(500, 0).optional() }, req);
  await offers.cancel(req.auth.userId, id(req.params.id), note);
  res.json({ cancelled: true });
});

module.exports = { creator: creatorSide, brand: brandSide, directory, admin: staffSide };
