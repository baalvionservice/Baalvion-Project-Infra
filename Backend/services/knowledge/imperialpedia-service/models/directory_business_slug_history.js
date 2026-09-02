module.exports = function (sequelize, DataTypes) {
    // Every retired slug is kept forever so a published URL can 301 instead of 404.
    // city_id is captured at rename time because a business can later move city and the old
    // URL must still resolve under the city it was originally published beneath.
    return sequelize.define('directory_business_slug_history', {
        id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        business_id: { type: DataTypes.UUID, allowNull: false },
        old_slug: { type: DataTypes.STRING(280), allowNull: false },
        city_id: { type: DataTypes.UUID, allowNull: true },
    }, {
        tableName: 'directory_business_slug_history',
        schema: 'imperialpedia',
        timestamps: true,
        underscored: true,
    });
};
