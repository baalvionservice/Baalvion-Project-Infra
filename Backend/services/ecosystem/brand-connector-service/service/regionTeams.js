'use strict';
// Regional staff teams: which countries a team covers and which creators that means.
// A country belongs to at most one team, so every creator has exactly one team or none.
const { Op } = require('sequelize');
const db = require('../models');

/** Countries covered by the teams the staff member belongs to. */
const myCountries = async (userId) => {
    const links = await db.MediaTeamMember.findAll({ where: { user_id: String(userId) }, attributes: ['team_id'], raw: true });
    if (!links.length) return [];
    const teams = await db.MediaTeam.findAll({ where: { id: links.map((l) => l.team_id) }, attributes: ['countries'], raw: true });
    return [...new Set(teams.flatMap((t) => t.countries))];
};

const allCoveredCountries = async () => {
    const teams = await db.MediaTeam.findAll({ attributes: ['countries'], raw: true });
    return [...new Set(teams.flatMap((t) => t.countries))];
};

/**
 * A creator condition for ?team=mine | none | <id>, or null when no team filter was asked for.
 * "none" is the queue nobody owns yet: no country given, or a country no team covers.
 */
const teamCondition = async (team, userId) => {
    if (!team) return null;
    if (team === 'mine') return { country: { [Op.in]: await myCountries(userId) } };
    if (team === 'none') {
        const covered = await allCoveredCountries();
        return covered.length ? { [Op.or]: [{ country: null }, { country: { [Op.notIn]: covered } }] } : {};
    }
    const row = await db.MediaTeam.findByPk(Number(team) || 0, { attributes: ['countries'], raw: true });
    return { country: { [Op.in]: row ? row.countries : [] } };
};

module.exports = { myCountries, allCoveredCountries, teamCondition };
