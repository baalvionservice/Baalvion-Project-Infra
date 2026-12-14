'use strict';
// Which brand a signed-in person works for: their own, or one that added them to its team.
const { one, fail } = require('./core');

const brandFor = (userId) => one(
  `SELECT b.*, CASE WHEN b.owner_user_id=$1 THEN 'owner' ELSE 'member' END AS my_role FROM ctmarket.brands b
   WHERE b.owner_user_id=$1 OR b.id IN (SELECT brand_id FROM ctmarket.brand_members WHERE user_id=$1 AND status='active')
   ORDER BY (b.owner_user_id=$1) DESC LIMIT 1`, [userId]);

const requireBrand = async (req) => (await brandFor(req.auth.userId)) || fail(409, 'NO_BRAND', 'Add your company first');

/** Money, prices, the company profile and the team are for the owner alone. */
const requireOwner = async (req) => {
  const brand = await requireBrand(req);
  if (brand.my_role !== 'owner') fail(403, 'OWNER_ONLY', 'Only the account owner can do this');
  return brand;
};

/** Everyone who should hear about a brand's campaigns. */
const peopleOf = async (db, brandId) => (await db.q(
  `SELECT owner_user_id AS user_id FROM ctmarket.brands WHERE id=$1
   UNION SELECT user_id FROM ctmarket.brand_members WHERE brand_id=$1 AND status='active'`, [brandId])).map((r) => r.user_id);

module.exports = { brandFor, requireBrand, requireOwner, peopleOf };
