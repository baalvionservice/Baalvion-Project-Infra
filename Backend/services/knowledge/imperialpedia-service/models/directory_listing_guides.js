// Editorial copy for one city x category listing page. See service/directory/listingGuideService.js
// for what the generator will and will not assert.
module.exports = (sequelize, DataTypes) => {
    const DirectoryListingGuide = sequelize.define(
        'DirectoryListingGuide',
        {
            id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
            city_id: { type: DataTypes.UUID, allowNull: true },
            category_id: { type: DataTypes.UUID, allowNull: true },
            intro: { type: DataTypes.TEXT, allowNull: false },
            // The figures the prose asserts, kept so the text can be checked against them.
            stats: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
            // 'edited' rows are never overwritten by a regeneration.
            source: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'generated' },
            status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'published' },
            generated_at: { type: DataTypes.DATE, allowNull: true },
        },
        {
            schema: 'imperialpedia',
            tableName: 'directory_listing_guides',
            underscored: true,
            createdAt: 'created_at',
            updatedAt: 'updated_at',
        },
    );

    DirectoryListingGuide.associate = (models) => {
        DirectoryListingGuide.belongsTo(models.DirectoryCity, { foreignKey: 'city_id', as: 'city' });
        DirectoryListingGuide.belongsTo(models.DirectoryCategory, { foreignKey: 'category_id', as: 'category' });
    };

    return DirectoryListingGuide;
};
