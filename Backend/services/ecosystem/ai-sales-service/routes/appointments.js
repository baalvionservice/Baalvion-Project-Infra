'use strict';
const express = require('express');
const { z } = require('zod');
const { inRole, UUID } = require('../middleware/auth');
const appointments = require('../service/appointments');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('calendarId', uuidParam('Calendar'));
router.param('appointmentId', uuidParam('Appointment'));

const day = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
    .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');
const instant = z.string().datetime({ offset: true });
const uuid = z.string().regex(UUID);
const range = z.object({
    day: z.number().int().min(0).max(6), start: z.number().int().min(0).max(1435), end: z.number().int().min(5).max(1440),
}).strict().refine((r) => r.end > r.start, 'The end must come after the start');

const schemas = {
    calendar: z.object({
        name: z.string().trim().min(2).max(80),
        slotMinutes: z.number().int().min(5).max(240),
        hours: z.array(range).min(1).max(28),
        agentBooks: z.boolean().optional(),
    }).strict(),
    dayOff: z.object({ day, reason: z.string().trim().max(200).optional() }).strict(),
    dayQuery: z.object({ day }),
    book: z.object({
        calendarId: uuid, startsAt: instant, name: z.string().trim().min(2).max(120),
        phone: z.string().trim().min(6).max(30), note: z.string().trim().max(500).optional(), mayCall: z.boolean().optional(),
    }).strict(),
    move: z.object({ startsAt: instant, calendarId: uuid.optional() }).strict(),
    close: z.object({ status: z.enum(['attended', 'missed', 'cancelled']) }).strict(),
};

const ws = '/workspaces/:workspaceId';
const anyone = inRole();
const managers = inRole('owner', 'manager');
const calendar = `${ws}/calendars/:calendarId`;
const appointment = `${ws}/appointments/:appointmentId`;

router.get(`${ws}/calendars`, anyone, handle((req) => appointments.calendars.list(req.workspace)));
router.post(`${ws}/calendars`, managers, smallBody,
    handle((req) => appointments.calendars.save(req.workspace, me(req), null, parse(schemas.calendar, req.body)), 201));
router.put(calendar, managers, smallBody,
    handle((req) => appointments.calendars.save(req.workspace, me(req), req.params.calendarId, parse(schemas.calendar, req.body))));
router.post(`${calendar}/close`, managers, handle((req) => appointments.calendars.archive(req.workspace, me(req), req.params.calendarId)));
router.post(`${calendar}/days-off`, managers, smallBody,
    handle((req) => appointments.addDayOff(req.workspace, me(req), req.params.calendarId, parse(schemas.dayOff, req.body)), 201));
router.post(`${calendar}/days-off/remove`, managers, smallBody,
    handle((req) => appointments.calendars.removeDayOff(req.workspace, me(req), req.params.calendarId, parse(schemas.dayQuery, req.body).day)));
router.get(`${calendar}/free`, anyone,
    handle((req) => appointments.free(req.workspace, req.params.calendarId, parse(schemas.dayQuery, req.query).day)));

router.get(`${ws}/appointments`, anyone, handle((req) => appointments.dayView(req.workspace, parse(schemas.dayQuery, req.query).day)));
router.post(`${ws}/appointments`, anyone, smallBody,
    handle((req) => appointments.book(req.workspace, me(req), parse(schemas.book, req.body)), 201));
router.post(`${appointment}/move`, anyone, smallBody,
    handle((req) => appointments.move(req.workspace, me(req), req.params.appointmentId, parse(schemas.move, req.body))));
router.post(`${appointment}/close`, anyone, smallBody,
    handle((req) => appointments.close(req.workspace, me(req), req.params.appointmentId, parse(schemas.close, req.body))));

module.exports = router;
