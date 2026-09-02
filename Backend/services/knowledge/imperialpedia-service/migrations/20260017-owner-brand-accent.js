'use strict';

// An opt-in brand accent, settable only by a verified owner.
//
// This is deliberately NOT a canonical business field and NOT a provider field. It is
// presentation chosen by someone who has proven they own the listing, which makes it a
// different kind of data from anything a provider supplies:
//
//   * A provider must never set it. Scraping a brand colour off forty thousand third-party
//     sites is unreliable (most return framework defaults), implies an affiliation that does
//     not exist, and turns colour contrast into a lottery across pages we do not control.
//   * An owner setting it IS accurate, because they are the brand — and it is earned, since
//     it only becomes possible after a claim is approved.
//
// Stored as a plain hex string rather than a palette reference: the value comes from a colour
// input, and the render path clamps it for contrast rather than trusting it.
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.addColumn(
            { tableName: 'directory_businesses', schema: 'imperialpedia' },
            'owner_accent_color',
            {
                // #rrggbb. Validated on write and contrast-checked on render — a colour that
                // would fail against the page background is ignored rather than shown.
                type: Sequelize.STRING(7),
                allowNull: true,
                comment: 'Owner-chosen brand accent (#rrggbb). Only settable via an approved claim.',
            },
        );
    },

    async down(queryInterface) {
        await queryInterface.removeColumn(
            { tableName: 'directory_businesses', schema: 'imperialpedia' },
            'owner_accent_color',
        );
    },
};
