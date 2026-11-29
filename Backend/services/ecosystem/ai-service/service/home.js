'use strict';
// What a person's dashboard should draw their eye to, across every workspace they belong to.
const db = require('../db/pool');

async function summary(userId) {
    const mine = 'organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = $1)';
    const { rows: [r] } = await db.query(
        `SELECT
            (SELECT COUNT(*)::int FROM posts WHERE ${mine} AND status = 'due' AND deleted_at IS NULL) AS due_posts,
            (SELECT COUNT(*)::int FROM posts WHERE ${mine} AND status = 'scheduled' AND deleted_at IS NULL) AS scheduled_posts,
            (SELECT COUNT(*)::int FROM workflow_runs WHERE ${mine} AND status = 'waiting_approval') AS approvals,
            (SELECT COUNT(*)::int FROM workflow_runs WHERE started_by = $1 AND status = 'failed' AND created_at > now() - interval '7 days') AS failed_runs,
            -- Where to send someone who clicks: the workspace holding the longest-waiting item.
            (SELECT organization_id FROM posts WHERE ${mine} AND status = 'due' AND deleted_at IS NULL ORDER BY scheduled_at LIMIT 1) AS due_in,
            (SELECT organization_id FROM posts WHERE ${mine} AND status = 'scheduled' AND deleted_at IS NULL ORDER BY scheduled_at LIMIT 1) AS scheduled_in,
            (SELECT organization_id FROM workflow_runs WHERE ${mine} AND status = 'waiting_approval' ORDER BY created_at LIMIT 1) AS approval_in,
            (SELECT organization_id FROM workflow_runs WHERE started_by = $1 AND status = 'failed' ORDER BY created_at DESC LIMIT 1) AS failed_in,
            EXISTS (SELECT 1 FROM brands WHERE ${mine} AND deleted_at IS NULL) AS brand,
            EXISTS (SELECT 1 FROM uploads WHERE user_id = $1 AND deleted_at IS NULL) AS file,
            EXISTS (SELECT 1 FROM posts WHERE ${mine} AND deleted_at IS NULL) AS post,
            EXISTS (SELECT 1 FROM workflows WHERE ${mine} AND deleted_at IS NULL) AS workflow,
            EXISTS (SELECT 1 FROM generation_jobs WHERE user_id = $1 AND status = 'succeeded') AS generation`,
        [userId],
    );
    return {
        attention: {
            duePosts: r.due_posts, scheduledPosts: r.scheduled_posts, approvals: r.approvals, failedRuns: r.failed_runs,
            workspace: { duePosts: r.due_in, scheduledPosts: r.scheduled_in, approvals: r.approval_in, failedRuns: r.failed_in },
        },
        progress: { brand: r.brand, file: r.file, post: r.post, workflow: r.workflow, generation: r.generation },
    };
}

module.exports = { summary };
