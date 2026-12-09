'use strict';
/**
 * Fills a local database with a clearly labelled demo developer and invented leads.
 *   DEMO_OWNER_USER_ID=<your auth user id> pnpm --filter ai-sales-service run seed:demo
 */
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config/appConfig');
const { pool, asUser } = require('../db');
const workspaces = require('../service/workspaces');
const projects = require('../service/projects');
const imports = require('../service/imports');

const NAME = 'Yashwant Avenue Developer (demo)';

async function main() {
    if (config.isProd) throw new Error('Demo data is never loaded into production.');
    const owner = process.env.DEMO_OWNER_USER_ID || 'demo-owner';

    const existing = await asUser(owner, async (client) => (await client.query(
        `SELECT 1 FROM workspace_members m JOIN workspaces w ON w.id = m.tenant_id
         WHERE m.user_id = $1 AND w.name = $2`, [owner, NAME],
    )).rowCount);
    if (existing) {
        console.log('[ai-sales] demo workspace already exists');
        return;
    }

    const workspace = await workspaces.create(owner, { name: NAME, ownerUserId: owner, isDemo: true });
    const project = await projects.create(workspace.id, owner, { name: 'Yashwant Avenue (demo)' });
    const csv = fs.readFileSync(path.join(__dirname, 'demo-leads.csv'), 'utf8');
    const result = await imports.run(workspace, owner, { filename: 'demo-leads.csv', csv, projectId: project.id });
    console.log(`[ai-sales] demo workspace ${workspace.id} for user '${owner}'`);
    console.log('[ai-sales] import summary', result.summary);
}

main()
    .then(() => pool.end())
    .catch(async (err) => {
        console.error('[ai-sales] seed failed:', err.message);
        await pool.end().catch(() => {});
        process.exit(1);
    });
