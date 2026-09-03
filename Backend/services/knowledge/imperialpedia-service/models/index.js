'use strict';
const { Sequelize, DataTypes } = require('sequelize');
const { buildPgSsl } = require('@baalvion/auth-node');
const config = require('../config/appConfig');

const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
    host: config.db.host,
    port: config.db.port,
    dialect: 'postgres',
    dialectOptions: { ssl: buildPgSsl() },
    logging: config.env === 'development' ? console.log : false,
    define: { underscored: true, timestamps: true },
});

const db = { sequelize, Sequelize };

db.Article = require('./articles')(sequelize, DataTypes);
db.AssetSummary = require('./asset_summaries')(sequelize, DataTypes);
db.CommunityPost = require('./community_posts')(sequelize, DataTypes);
db.Comment = require('./comments')(sequelize, DataTypes);
db.Vote = require('./votes')(sequelize, DataTypes);
db.CreatorProfile = require('./creator_profiles')(sequelize, DataTypes);
db.LeaderboardEntry = require('./leaderboard_entries')(sequelize, DataTypes);
db.CalculatorResult = require('./calculator_results')(sequelize, DataTypes);
db.Entity = require('./entities')(sequelize, DataTypes);
db.MarketAsset = require('./market_assets')(sequelize, DataTypes);
db.CommunityDebate = require('./community_debates')(sequelize, DataTypes);
db.AssetSentiment = require('./asset_sentiments')(sequelize, DataTypes);
db.WatchlistItem = require('./watchlist_items')(sequelize, DataTypes);
db.PortfolioHolding = require('./portfolio_holdings')(sequelize, DataTypes);
db.GlossaryTerm = require('./glossary_terms')(sequelize, DataTypes);
db.GlossaryExample = require('./glossary_examples')(sequelize, DataTypes);
db.GlossaryRelation = require('./glossary_relations')(sequelize, DataTypes);
db.WorldConfig = require('./world_config')(sequelize, DataTypes);
db.Plan = require('./plans')(sequelize, DataTypes);
db.Subscription = require('./subscriptions')(sequelize, DataTypes);
db.Payment = require('./payments')(sequelize, DataTypes);
db.AffiliateProduct = require('./affiliate_products')(sequelize, DataTypes);
db.AffiliateClick = require('./affiliate_clicks')(sequelize, DataTypes);
db.NewsletterSubscriber = require('./newsletter_subscribers')(sequelize, DataTypes);

// --- Global business directory -------------------------------------------------------
// Separate `directory_`-prefixed tables so the directory module never mixes with the
// article/glossary system that owns the unprefixed tables above.
db.DirectoryCountry = require('./directory_countries')(sequelize, DataTypes);
db.DirectoryRegion = require('./directory_regions')(sequelize, DataTypes);
db.DirectoryCity = require('./directory_cities')(sequelize, DataTypes);
db.DirectoryLocality = require('./directory_localities')(sequelize, DataTypes);
db.DirectoryCategory = require('./directory_categories')(sequelize, DataTypes);
db.DirectoryBusiness = require('./directory_businesses')(sequelize, DataTypes);
db.DirectoryBusinessCategory = require('./directory_business_categories')(sequelize, DataTypes);
db.DirectoryBusinessSlugHistory = require('./directory_business_slug_history')(sequelize, DataTypes);
db.DirectoryImportBatch = require('./directory_import_batches')(sequelize, DataTypes);
db.DirectoryImportRecord = require('./directory_import_records')(sequelize, DataTypes);
db.DirectoryDuplicateCandidate = require('./directory_duplicate_candidates')(sequelize, DataTypes);
db.DirectoryLocationReview = require('./directory_location_reviews')(sequelize, DataTypes);
db.DirectoryCategoryMapping = require('./directory_category_mappings')(sequelize, DataTypes);
db.DirectoryListingGuide = require('./directory_listing_guides')(sequelize, DataTypes);
db.DirectoryProvider = require('./directory_providers')(sequelize, DataTypes);
db.DirectoryBusinessSource = require('./directory_business_sources')(sequelize, DataTypes);

// Business profile detail (Phase: production profiles). All of these hang off the CANONICAL
// business, never off a provider source row — a source row is one provider's historical
// statement, while these are what the public page renders and must survive that provider
// being re-prioritised or withdrawn.
db.DirectoryBusinessHours = require('./directory_business_hours')(sequelize, DataTypes);
db.DirectoryBusinessImage = require('./directory_business_images')(sequelize, DataTypes);
db.DirectoryBusinessService = require('./directory_business_services')(sequelize, DataTypes);
db.DirectoryAttributeDefinition = require('./directory_attribute_definitions')(sequelize, DataTypes);
db.DirectoryBusinessAttribute = require('./directory_business_attributes')(sequelize, DataTypes);
db.DirectoryBusinessContact = require('./directory_business_contacts')(sequelize, DataTypes);

// Ownership and accountability.
db.DirectoryBusinessClaim = require('./directory_business_claims')(sequelize, DataTypes);
db.DirectoryBusinessFieldOverride = require('./directory_business_field_overrides')(sequelize, DataTypes);
db.DirectoryAuditLog = require('./directory_audit_log')(sequelize, DataTypes);

// Explicit geography mappings ("CA" -> California). Consulted by the location resolver
// before anything fuzzy is attempted, and never written by the importer itself.
db.DirectoryGeographyAlias = require('./directory_geography_aliases')(sequelize, DataTypes);

// Associations
// Plan -> Subscriptions / Payments -> Subscription (billing)
db.Plan.hasMany(db.Subscription, { foreignKey: 'plan_id', as: 'subscriptions' });
db.Subscription.belongsTo(db.Plan, { foreignKey: 'plan_id', as: 'plan' });
db.Subscription.hasMany(db.Payment, { foreignKey: 'subscription_id', as: 'payments' });
db.Payment.belongsTo(db.Subscription, { foreignKey: 'subscription_id', as: 'subscription' });
// Article -> CreatorProfile (author)
db.Article.belongsTo(db.CreatorProfile, { foreignKey: 'author_id', targetKey: 'user_id', as: 'creatorProfile', constraints: false });
db.CreatorProfile.hasMany(db.Article, { foreignKey: 'author_id', sourceKey: 'user_id', as: 'articles', constraints: false });

// AffiliateProduct -> Article (loose, optional — see models/affiliate_products.js)
db.AffiliateProduct.belongsTo(db.Article, { foreignKey: 'article_id', as: 'article', constraints: false });
// AffiliateProduct -> AffiliateClick (real FK — click log is owned by this service, unlike Article)
db.AffiliateProduct.hasMany(db.AffiliateClick, { foreignKey: 'product_id', as: 'clicks', onDelete: 'CASCADE' });
db.AffiliateClick.belongsTo(db.AffiliateProduct, { foreignKey: 'product_id', as: 'product' });

// CommunityPost -> Comments
db.CommunityPost.hasMany(db.Comment, { foreignKey: 'post_id', as: 'comments' });
db.Comment.belongsTo(db.CommunityPost, { foreignKey: 'post_id', as: 'post' });

// Comment self-referencing (threaded)
db.Comment.hasMany(db.Comment, { foreignKey: 'parent_id', as: 'replies' });
db.Comment.belongsTo(db.Comment, { foreignKey: 'parent_id', as: 'parent' });

// Vote polymorphic (no FK constraints — handled in code)
// Vote.user_id, Vote.target_type, Vote.target_id

// Glossary: term -> examples (1:N) and term -> relations (1:N, typed graph edges).
db.GlossaryTerm.hasMany(db.GlossaryExample, { foreignKey: 'term_id', as: 'examples', onDelete: 'CASCADE' });
db.GlossaryExample.belongsTo(db.GlossaryTerm, { foreignKey: 'term_id', as: 'term' });
db.GlossaryTerm.hasMany(db.GlossaryRelation, { foreignKey: 'term_id', as: 'relations', onDelete: 'CASCADE' });
db.GlossaryRelation.belongsTo(db.GlossaryTerm, { foreignKey: 'related_id', as: 'related', constraints: false });

// --- Directory associations ----------------------------------------------------------
// Geography spine: Country > Region > City > Locality. Every level also keeps a direct
// country_id so a country-wide query never has to walk the chain.
db.DirectoryCountry.hasMany(db.DirectoryRegion, { foreignKey: 'country_id', as: 'regions' });
db.DirectoryRegion.belongsTo(db.DirectoryCountry, { foreignKey: 'country_id', as: 'country' });

db.DirectoryCountry.hasMany(db.DirectoryCity, { foreignKey: 'country_id', as: 'cities' });
db.DirectoryCity.belongsTo(db.DirectoryCountry, { foreignKey: 'country_id', as: 'country' });
db.DirectoryRegion.hasMany(db.DirectoryCity, { foreignKey: 'region_id', as: 'cities' });
db.DirectoryCity.belongsTo(db.DirectoryRegion, { foreignKey: 'region_id', as: 'region' });

db.DirectoryCity.hasMany(db.DirectoryLocality, { foreignKey: 'city_id', as: 'localities' });
db.DirectoryLocality.belongsTo(db.DirectoryCity, { foreignKey: 'city_id', as: 'city' });
db.DirectoryLocality.belongsTo(db.DirectoryRegion, { foreignKey: 'region_id', as: 'region' });
db.DirectoryLocality.belongsTo(db.DirectoryCountry, { foreignKey: 'country_id', as: 'country' });

// Category tree — self-referencing, unlimited depth.
db.DirectoryCategory.hasMany(db.DirectoryCategory, { foreignKey: 'parent_id', as: 'children' });
db.DirectoryCategory.belongsTo(db.DirectoryCategory, { foreignKey: 'parent_id', as: 'parent' });

// Business > location.
db.DirectoryBusiness.belongsTo(db.DirectoryCountry, { foreignKey: 'country_id', as: 'country' });
db.DirectoryBusiness.belongsTo(db.DirectoryRegion, { foreignKey: 'region_id', as: 'region' });
db.DirectoryBusiness.belongsTo(db.DirectoryCity, { foreignKey: 'city_id', as: 'city' });
db.DirectoryBusiness.belongsTo(db.DirectoryLocality, { foreignKey: 'locality_id', as: 'locality' });
db.DirectoryCity.hasMany(db.DirectoryBusiness, { foreignKey: 'city_id', as: 'businesses' });
db.DirectoryRegion.hasMany(db.DirectoryBusiness, { foreignKey: 'region_id', as: 'businesses' });
db.DirectoryCountry.hasMany(db.DirectoryBusiness, { foreignKey: 'country_id', as: 'businesses' });

// Business <-> Category (many-to-many through an explicit pivot model so `is_primary`
// is readable/writable rather than hidden inside a generated join table).
db.DirectoryBusiness.belongsToMany(db.DirectoryCategory, {
    through: db.DirectoryBusinessCategory,
    foreignKey: 'business_id',
    otherKey: 'category_id',
    as: 'categories',
});
db.DirectoryCategory.belongsToMany(db.DirectoryBusiness, {
    through: db.DirectoryBusinessCategory,
    foreignKey: 'category_id',
    otherKey: 'business_id',
    as: 'businesses',
});

// Slug history -> business, for 301s off retired URLs.
db.DirectoryBusiness.hasMany(db.DirectoryBusinessSlugHistory, { foreignKey: 'business_id', as: 'slugHistory', onDelete: 'CASCADE' });
db.DirectoryBusinessSlugHistory.belongsTo(db.DirectoryBusiness, { foreignKey: 'business_id', as: 'business' });

// Self-reference for merged duplicates (no FK constraint: the survivor may be written in
// the same transaction that flags the loser).
db.DirectoryBusiness.belongsTo(db.DirectoryBusiness, { foreignKey: 'duplicate_of_id', as: 'duplicateOf', constraints: false });

// Import pipeline.
db.DirectoryImportBatch.hasMany(db.DirectoryImportRecord, { foreignKey: 'batch_id', as: 'records', onDelete: 'CASCADE' });
db.DirectoryImportRecord.belongsTo(db.DirectoryImportBatch, { foreignKey: 'batch_id', as: 'batch' });
db.DirectoryImportBatch.hasMany(db.DirectoryLocationReview, { foreignKey: 'import_batch_id', as: 'locationReviews', onDelete: 'CASCADE' });
db.DirectoryLocationReview.belongsTo(db.DirectoryImportBatch, { foreignKey: 'import_batch_id', as: 'batch' });
db.DirectoryLocationReview.belongsTo(db.DirectoryImportRecord, { foreignKey: 'import_record_id', as: 'record', constraints: false });
// Candidate location refs are advisory until a reviewer approves them, so no FK constraint.
db.DirectoryLocationReview.belongsTo(db.DirectoryCity, { foreignKey: 'candidate_city_id', as: 'candidateCity', constraints: false });
db.DirectoryLocationReview.belongsTo(db.DirectoryRegion, { foreignKey: 'candidate_region_id', as: 'candidateRegion', constraints: false });
db.DirectoryLocationReview.belongsTo(db.DirectoryCountry, { foreignKey: 'candidate_country_id', as: 'candidateCountry', constraints: false });

db.DirectoryCategoryMapping.belongsTo(db.DirectoryCategory, { foreignKey: 'category_id', as: 'category', constraints: false });

// Provider <-> BusinessSource <-> Business. A business has many sources; a source belongs to
// exactly one provider. RESTRICT on the provider FK (see the migration) so disabling or
// deleting a provider can never silently cascade away the businesses that depended on it.
db.DirectoryProvider.hasMany(db.DirectoryBusinessSource, { foreignKey: 'provider_id', as: 'sources' });
db.DirectoryBusinessSource.belongsTo(db.DirectoryProvider, { foreignKey: 'provider_id', as: 'provider' });

db.DirectoryBusiness.hasMany(db.DirectoryBusinessSource, { foreignKey: 'business_id', as: 'sources', onDelete: 'CASCADE' });
db.DirectoryBusinessSource.belongsTo(db.DirectoryBusiness, { foreignKey: 'business_id', as: 'business' });

// Denormalised winner of the priority contest — lets a listing filter on provider licence
// without joining every source row.
db.DirectoryBusiness.belongsTo(db.DirectoryProvider, { foreignKey: 'primary_provider_id', as: 'primaryProvider', constraints: false });

// --- Business profile detail ----------------------------------------------------------
// Every one of these is CASCADE on the business: deleting a canonical business must not leave
// orphaned hours or images that a later business could inherit by id reuse.
for (const [model, alias] of [
    [db.DirectoryBusinessHours, 'hours'],
    [db.DirectoryBusinessImage, 'images'],
    [db.DirectoryBusinessService, 'services'],
    [db.DirectoryBusinessAttribute, 'attributes'],
    [db.DirectoryBusinessContact, 'contacts'],
]) {
    db.DirectoryBusiness.hasMany(model, { foreignKey: 'business_id', as: alias, onDelete: 'CASCADE' });
    model.belongsTo(db.DirectoryBusiness, { foreignKey: 'business_id', as: 'business' });
    // Which provider supplied the row, when it came from one. `constraints: false` because the
    // column is nullable for owner/admin rows and Sequelize would otherwise require a match.
    model.belongsTo(db.DirectoryProvider, { foreignKey: 'provider_id', as: 'provider', constraints: false });
}

db.DirectoryBusinessAttribute.belongsTo(db.DirectoryAttributeDefinition, { foreignKey: 'definition_id', as: 'definition' });
db.DirectoryAttributeDefinition.hasMany(db.DirectoryBusinessAttribute, { foreignKey: 'definition_id', as: 'values' });
db.DirectoryBusinessService.belongsTo(db.DirectoryCategory, { foreignKey: 'category_id', as: 'category', constraints: false });

// --- Ownership ---------------------------------------------------------------------------
// Editorial copy for one city x category listing page.
db.DirectoryListingGuide.belongsTo(db.DirectoryCity, { foreignKey: 'city_id', as: 'city' });
db.DirectoryListingGuide.belongsTo(db.DirectoryCategory, { foreignKey: 'category_id', as: 'category' });
db.DirectoryBusiness.hasMany(db.DirectoryBusinessClaim, { foreignKey: 'business_id', as: 'claims', onDelete: 'CASCADE' });
db.DirectoryBusinessClaim.belongsTo(db.DirectoryBusiness, { foreignKey: 'business_id', as: 'business' });

db.DirectoryBusiness.hasMany(db.DirectoryBusinessFieldOverride, { foreignKey: 'business_id', as: 'fieldOverrides', onDelete: 'CASCADE' });
db.DirectoryBusinessFieldOverride.belongsTo(db.DirectoryBusiness, { foreignKey: 'business_id', as: 'business' });
db.DirectoryBusinessFieldOverride.belongsTo(db.DirectoryBusinessClaim, { foreignKey: 'claim_id', as: 'claim', constraints: false });
db.DirectoryBusinessClaim.hasMany(db.DirectoryBusinessFieldOverride, { foreignKey: 'claim_id', as: 'overrides', constraints: false });

// Denormalised pointer to the approved claim, so a page can show "claimed" without joining.
db.DirectoryBusiness.belongsTo(db.DirectoryBusinessClaim, { foreignKey: 'claimed_by_claim_id', as: 'approvedClaim', constraints: false });

db.DirectoryImportBatch.belongsTo(db.DirectoryProvider, { foreignKey: 'provider_id', as: 'provider', constraints: false });
db.DirectoryProvider.hasMany(db.DirectoryImportBatch, { foreignKey: 'provider_id', as: 'batches', constraints: false });

module.exports = db;
