'use strict';
// admin-service :: support desk — reporting. Every query carries the caller's brand scope.

const { AppError } = require('../utils/errors');
const svc = require('./supportService');
const access = require('./supportAccess');
const sitesSvc = require('./supportSites');

const DAY = 24 * 3600 * 1000;

/** Parse ?from&to (ISO dates). Default: last 30 days. Max span 366 days. */
function range({ from, to } = {}) {
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getTime() - 30 * DAY);
    if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime())) throw new AppError('VALIDATION_ERROR', 'from/to must be ISO dates', 400);
    if (start > end) throw new AppError('VALIDATION_ERROR', 'from must be before to', 400);
    if (end - start > 366 * DAY) throw new AppError('VALIDATION_ERROR', 'Report range is limited to 366 days', 400);
    return { start, end };
}

function baseFilter(acc, { siteId }, start, end, alias = 't') {
    const where = [`${alias}.created_at >= $1`, `${alias}.created_at < $2`]; const bind = [start, end];
    access.scopeWhere(acc, where, bind, `${alias}.site_id`);
    if (siteId && siteId !== 'all') {
        if (!access.canSeeSite(acc, siteId)) throw new AppError('FORBIDDEN', 'You do not have access to that site', 403);
        bind.push(siteId); where.push(`${alias}.site_id = $${bind.length}`);
    }
    return { where: where.join(' AND '), bind };
}

async function summary(acc, params = {}) {
    await svc.ensureSchema();
    access.assertCan(acc, 'report.read');
    const { start, end } = range(params);
    const { where, bind } = baseFilter(acc, params, start, end);
    return svc.tx(async (q) => {
        const [tot] = await q(`
            SELECT COUNT(*)::int AS created,
                   COUNT(*) FILTER (WHERE t.resolved_at IS NOT NULL)::int AS resolved,
                   COUNT(*) FILTER (WHERE t.status IN ('open','pending','escalated'))::int AS still_open,
                   COUNT(*) FILTER (WHERE t.escalation_level > 0)::int AS escalated,
                   COUNT(*) FILTER (WHERE t.sla_breached)::int AS sla_breached,
                   COUNT(*) FILTER (WHERE t.channel = 'email')::int AS via_email,
                   COALESCE(AVG(EXTRACT(EPOCH FROM (t.first_response_at - t.created_at))) FILTER (WHERE t.first_response_at IS NOT NULL), 0) AS avg_first_response_s,
                   COALESCE(AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at))) FILTER (WHERE t.resolved_at IS NOT NULL), 0) AS avg_resolution_s
              FROM admin.support_tickets t WHERE ${where}`, bind);
        const group = (col) => q(`SELECT t.${col} AS k, COUNT(*)::int AS n FROM admin.support_tickets t WHERE ${where} GROUP BY 1 ORDER BY 2 DESC`, bind);
        const byStatus = await group('status');
        const byPriority = await group('priority');
        const byCategory = await group('category');
        const bySite = await q(`
            SELECT t.site_id AS k, COUNT(*)::int AS created,
                   COUNT(*) FILTER (WHERE t.status IN ('open','pending','escalated'))::int AS open,
                   COUNT(*) FILTER (WHERE t.sla_breached)::int AS sla_breached,
                   COALESCE(AVG(EXTRACT(EPOCH FROM (t.first_response_at - t.created_at))) FILTER (WHERE t.first_response_at IS NOT NULL), 0) AS avg_first_response_s,
                   (SELECT AVG(f.rating)::float FROM admin.support_feedback f WHERE f.site_id = t.site_id AND f.created_at >= $1 AND f.created_at < $2) AS csat
              FROM admin.support_tickets t WHERE ${where} GROUP BY t.site_id ORDER BY 2 DESC`, bind);
        const perDay = await q(`SELECT to_char(date_trunc('day', t.created_at), 'YYYY-MM-DD') AS day, COUNT(*)::int AS created
                                  FROM admin.support_tickets t WHERE ${where} GROUP BY 1 ORDER BY 1`, bind);

        const fw = ['f.created_at >= $1', 'f.created_at < $2']; const fb = [start, end];
        access.scopeWhere(acc, fw, fb, 'f.site_id');
        if (params.siteId && params.siteId !== 'all') { fb.push(params.siteId); fw.push(`f.site_id = $${fb.length}`); }
        const [c] = await q(`SELECT AVG(f.rating)::float AS avg, COUNT(*)::int AS n,
                                    COUNT(*) FILTER (WHERE f.rating <= 2)::int AS low FROM admin.support_feedback f WHERE ${fw.join(' AND ')}`, fb);

        const siteName = (id) => { const m = id ? sitesSvc.siteMeta(id) : null; return m ? m.name : (id || 'Unassigned (legacy)'); };
        return {
            range: { from: start.toISOString(), to: end.toISOString() },
            totals: {
                created: tot.created, resolved: tot.resolved, open: tot.still_open, escalated: tot.escalated,
                slaBreached: tot.sla_breached, viaEmail: tot.via_email,
                avgFirstResponseSeconds: Math.round(parseFloat(tot.avg_first_response_s) || 0),
                avgResolutionSeconds: Math.round(parseFloat(tot.avg_resolution_s) || 0),
            },
            csat: { average: c.n ? Math.round(c.avg * 100) / 100 : null, responses: c.n, lowRatings: c.low },
            byStatus: byStatus.map((r) => ({ key: r.k, count: r.n })),
            byPriority: byPriority.map((r) => ({ key: r.k, count: r.n })),
            byCategory: byCategory.map((r) => ({ key: r.k, count: r.n })),
            bySite: bySite.map((r) => ({ siteId: r.k, siteName: siteName(r.k), created: r.created, open: r.open, slaBreached: r.sla_breached,
                avgFirstResponseSeconds: Math.round(parseFloat(r.avg_first_response_s) || 0), csat: r.csat == null ? null : Math.round(r.csat * 100) / 100 })),
            perDay: perDay.map((r) => ({ day: r.day, created: r.created })),
        };
    });
}

/** Per-agent workload — lead and above (it is a view of colleagues' performance). */
async function agents(acc, params = {}) {
    await svc.ensureSchema();
    access.assertCan(acc, 'agent.read');
    const { start, end } = range(params);
    const { where, bind } = baseFilter(acc, params, start, end);
    return svc.tx(async (q) => {
        const rows = await q(`
            SELECT t.assignee_id, MAX(t.assignee_name) AS name,
                   COUNT(*)::int AS assigned,
                   COUNT(*) FILTER (WHERE t.resolved_at IS NOT NULL)::int AS resolved,
                   COUNT(*) FILTER (WHERE t.status IN ('open','pending','escalated'))::int AS open,
                   COUNT(*) FILTER (WHERE t.sla_breached)::int AS sla_breached,
                   COALESCE(AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at))) FILTER (WHERE t.resolved_at IS NOT NULL), 0) AS avg_resolution_s,
                   AVG(f.rating)::float AS csat
              FROM admin.support_tickets t LEFT JOIN admin.support_feedback f ON f.ticket_id = t.id WHERE ${where} AND t.assignee_id IS NOT NULL GROUP BY t.assignee_id ORDER BY assigned DESC`, bind);
        return rows.map((r) => ({
            agentId: String(r.assignee_id), name: r.name || '', assigned: r.assigned, resolved: r.resolved, open: r.open, slaBreached: r.sla_breached,
            avgResolutionSeconds: Math.round(parseFloat(r.avg_resolution_s) || 0), csat: r.csat == null ? null : Math.round(r.csat * 100) / 100,
        }));
    });
}

// Spreadsheet formula injection guard: a cell that starts with = + - @ is read as a formula.
const cell = (v) => {
    let s = v == null ? '' : String(v instanceof Date ? v.toISOString() : v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function exportCsv(acc, params = {}) {
    await svc.ensureSchema();
    access.assertCan(acc, 'report.export');
    const { start, end } = range(params);
    const { where, bind } = baseFilter(acc, params, start, end);
    return svc.tx(async (q) => {
        const rows = await q(`SELECT t.ticket_number, t.site_id, t.created_at, t.status, t.priority, t.category, t.channel, t.escalation_level,
                                     t.first_response_at, t.resolved_at, t.sla_breached, t.assignee_name,
                                     (SELECT f.rating FROM admin.support_feedback f WHERE f.ticket_id = t.id) AS rating
                                FROM admin.support_tickets t WHERE ${where} ORDER BY t.created_at LIMIT 50000`, bind);
        // Contact details are deliberately NOT in the export: it is for performance reporting.
        await svc.record(q, { actorType: 'staff', actorId: acc.userId, actorLabel: acc.label, siteId: params.siteId && params.siteId !== 'all' ? params.siteId : null, action: 'report.exported', details: { rows: rows.length } });
        const head = ['ticket_number', 'site_id', 'created_at', 'status', 'priority', 'category', 'channel', 'escalation_level', 'first_response_at', 'resolved_at', 'sla_breached', 'assignee', 'csat_rating'];
        const lines = [head.join(',')];
        for (const r of rows) lines.push([r.ticket_number, r.site_id, r.created_at, r.status, r.priority, r.category, r.channel, r.escalation_level, r.first_response_at, r.resolved_at, r.sla_breached, r.assignee_name, r.rating].map(cell).join(','));
        return lines.join('\n') + '\n';
    });
}

module.exports = { summary, agents, exportCsv, range, cell };
