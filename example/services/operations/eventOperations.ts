import { dbService } from '../../db/indexeddb';
import { CalendarCategory, CalendarEvent, RecurrenceRule, RecurrenceFrequency } from '../../types';
import { createCalendar, getCalendars } from './calendarOperations';
import { isOccurringOnDate } from '../../utils/recurrence';

export interface EventInputData extends Partial<CalendarEvent> {
  date?: string;
  recurrenceFrequency?: string;
  recurrenceInterval?: number;
  daysOfWeek?: number[];
  endRecurrenceDate?: string;
  skipConflictCheck?: boolean;
}

export interface EventConflictResult {
  hasConflict: boolean;
  conflictingEvent?: CalendarEvent;
  conflictDate?: string;
  conflictMessage?: string;
}

export async function resolveCalendar(
  calendarIdOrName: string | undefined,
  calendars: CalendarCategory[]
): Promise<CalendarCategory> {
  if (!calendarIdOrName || !calendarIdOrName.trim()) {
    const def = calendars.find(c => c.isDefault) || calendars[0];
    if (def) return def;
    return await createCalendar('My Calendar', '#039be5');
  }

  const raw = calendarIdOrName.trim();
  const clean = raw.toLowerCase();

  // 1. Direct ID match
  const byId = calendars.find(c => c.id === raw);
  if (byId) return byId;

  // 2. Case-insensitive name match
  const byName = calendars.find(c => c.name.toLowerCase().trim() === clean);
  if (byName) return byName;

  // 3. Not found: auto-create calendar with this name
  return await createCalendar(raw);
}

export function buildEventModel(
  input: EventInputData,
  defaultCalendarId: string,
  index = 0
): CalendarEvent {
  const title = (input.title as string) || 'Untitled Event';
  const rawStart = input.date || input.startDate || new Date().toISOString();
  const startDate = rawStart.split('T')[0].trim();
  const rawEnd = input.endDate || startDate;
  const endDate = rawEnd.split('T')[0].trim();

  const allDay = !!input.allDay;
  const startTime = allDay ? undefined : (input.startTime || '09:00');
  const endTime = allDay ? undefined : (input.endTime || '10:00');
  const description = input.description || undefined;
  const color = input.color || undefined;
  const calendarId = input.calendarId || defaultCalendarId;

  let recurrence: RecurrenceRule | undefined = input.recurrence;
  const freq = input.recurrenceFrequency as RecurrenceFrequency | undefined;
  if (freq && freq !== 'none') {
    const [y, m, d] = startDate.split('-').map(Number);
    const startObj = new Date(y, m - 1, d);
    const defaultDay = isNaN(startObj.getDay()) ? 1 : startObj.getDay();

    const daysOfWeek = Array.isArray(input.daysOfWeek) && input.daysOfWeek.length > 0
      ? input.daysOfWeek
      : [defaultDay];

    recurrence = {
      frequency: freq,
      interval: typeof input.recurrenceInterval === 'number' ? Math.max(1, input.recurrenceInterval) : 1,
      daysOfWeek,
      endRecurrenceDate: input.endRecurrenceDate ? input.endRecurrenceDate.split('T')[0].trim() : undefined,
    };
  }

  return {
    id: input.id || `event-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 5)}`,
    title,
    description,
    startDate,
    startTime,
    startRangeEnabled: input.startRangeEnabled,
    startDateMax: input.startDateMax ? input.startDateMax.split('T')[0].trim() : undefined,
    startTimeMax: input.startTimeMax,
    endDate,
    endTime,
    deadlineRangeEnabled: input.deadlineRangeEnabled,
    endDateMax: input.endDateMax ? input.endDateMax.split('T')[0].trim() : undefined,
    endTimeMax: input.endTimeMax,
    durationMinutes: input.durationMinutes,
    durationRangeEnabled: input.durationRangeEnabled,
    durationMinutesMax: input.durationMinutesMax,
    recurrence,
    dependencies: input.dependencies,
    fulfillOnce: input.fulfillOnce,
    fulfillmentRule: input.fulfillmentRule,
    fulfillmentHistory: input.fulfillmentHistory,
    isFulfilled: input.isFulfilled,
    fulfilledDate: input.fulfilledDate,
    allDay,
    calendarId,
    color,
    labels: input.labels || {},
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

export async function getEvents(filter?: {
  startDate?: string;
  endDate?: string;
  query?: string;
  calendarId?: string;
}): Promise<CalendarEvent[]> {
  const allEvents = await dbService.getAll<CalendarEvent>('events');
  const calendars = await getCalendars();
  let filtered = allEvents;

  if (filter?.calendarId) {
    const q = filter.calendarId.toLowerCase().trim();
    const matchingCal = calendars.find(c => c.id === filter.calendarId || c.name.toLowerCase().trim() === q);
    const validIds = new Set<string>();
    if (matchingCal) {
      validIds.add(matchingCal.id);
      validIds.add(matchingCal.name.toLowerCase().trim());
    } else {
      validIds.add(filter.calendarId);
    }
    filtered = filtered.filter(e => validIds.has(e.calendarId) || validIds.has(e.calendarId.toLowerCase().trim()));
  }

  if (filter?.startDate || filter?.endDate) {
    const start = (filter.startDate || '1970-01-01').split('T')[0].trim();
    const end = (filter.endDate || '2099-12-31').split('T')[0].trim();
    filtered = filtered.filter(e => {
      const eStart = (e.startDate || '').split('T')[0].trim();
      if (eStart >= start && eStart <= end) return true;
      if (e.recurrence && e.recurrence.frequency !== 'none') {
        const cut = e.recurrence.endRecurrenceDate ? e.recurrence.endRecurrenceDate.split('T')[0].trim() : undefined;
        if (cut && cut < start) return false;
        return true;
      }
      return false;
    });
  }

  if (filter?.query && filter.query.trim()) {
    const q = filter.query.toLowerCase().trim();
    filtered = filtered.filter(e =>
      e.title.toLowerCase().includes(q) ||
      (e.description && e.description.toLowerCase().includes(q))
    );
  }

  return filtered;
}

export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getPrevDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getNextDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function eventCrossesMidnight(ev: Partial<CalendarEvent>): boolean {
  if (ev.allDay || !ev.startTime) return false;
  const [sh, sm] = ev.startTime.split(':').map(Number);
  const startMin = (sh || 0) * 60 + (sm || 0);

  if (ev.endTime) {
    const [eh, em] = ev.endTime.split(':').map(Number);
    const endMin = (eh || 0) * 60 + (em || 0);
    if (endMin <= startMin) return true;
  }
  const hasRecurrence = !!(ev.recurrence && ev.recurrence.frequency && ev.recurrence.frequency !== 'none');
  if (!hasRecurrence && ev.endDate && ev.startDate && ev.endDate.split('T')[0] > ev.startDate.split('T')[0]) {
    return true;
  }
  if (ev.durationMinutes && (startMin + ev.durationMinutes > 1440)) {
    return true;
  }
  return false;
}

export interface DailyEventInterval {
  startMin: number;
  endMin: number;
  coreStartMin: number;
  coreEndMin: number;
  isMorningContinuation?: boolean;
}

function formatMinutesToString(mins: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function getDailyEventIntervals(ev: Partial<CalendarEvent>, dateStr: string): DailyEventInterval[] {
  if (ev.allDay || !ev.startTime) return [];
  const intervals: DailyEventInterval[] = [];

  const prevDateStr = getPrevDateStr(dateStr);
  const crossesMidnight = eventCrossesMidnight(ev);

  // 1. Morning continuation from previous day
  if (crossesMidnight && isOccurringOnDate(ev as any, prevDateStr)) {
    let endMin = 60;
    if (ev.endTime) {
      const [eh, em] = ev.endTime.split(':').map(Number);
      endMin = (eh || 0) * 60 + (em || 0);
    } else if (ev.durationMinutes) {
      const [sh, sm] = ev.startTime.split(':').map(Number);
      endMin = Math.max(15, (sh * 60 + sm) + ev.durationMinutes - 1440);
    }
    endMin = Math.min(1440, Math.max(15, endMin));

    let minEndMin = endMin;
    let maxEndMin = endMin;
    if (ev.deadlineRangeEnabled && ev.endTimeMax) {
      const [emh, emm] = ev.endTimeMax.split(':').map(Number);
      const eMax = (emh || 0) * 60 + (emm || 0);
      minEndMin = Math.min(endMin, eMax);
      maxEndMin = Math.max(endMin, eMax);
    } else if (ev.durationRangeEnabled && ev.durationMinutesMax) {
      const [sh, sm] = ev.startTime.split(':').map(Number);
      maxEndMin = Math.min(1440, Math.max(endMin, (sh * 60 + sm) + ev.durationMinutesMax - 1440));
    }

    intervals.push({
      startMin: 0,
      coreStartMin: 0,
      coreEndMin: minEndMin,
      endMin: maxEndMin,
      isMorningContinuation: true,
    });
  }

  // 2. Starts on dateStr
  if (isOccurringOnDate(ev as any, dateStr)) {
    const [sh, sm] = ev.startTime.split(':').map(Number);
    const startMin = (sh || 0) * 60 + (sm || 0);
    let minStartMin = startMin;
    let maxStartMin = startMin;
    if (ev.startRangeEnabled && ev.startTimeMax) {
      const [smh, smm] = ev.startTimeMax.split(':').map(Number);
      const sMax = (smh || 0) * 60 + (smm || 0);
      minStartMin = Math.min(startMin, sMax);
      maxStartMin = Math.max(startMin, sMax);
    }

    if (crossesMidnight) {
      intervals.push({
        startMin: minStartMin,
        coreStartMin: maxStartMin,
        coreEndMin: 1440,
        endMin: 1440,
        isMorningContinuation: false,
      });
    } else {
      let endMin = startMin + (ev.durationMinutes || 60);
      if (ev.endTime) {
        const [eh, em] = ev.endTime.split(':').map(Number);
        const parsedEnd = (eh || 0) * 60 + (em || 0);
        if (parsedEnd > startMin) endMin = parsedEnd;
      }
      endMin = Math.min(1440, endMin);

      let minEndMin = endMin;
      let maxEndMin = endMin;
      if (ev.deadlineRangeEnabled && ev.endTimeMax) {
        const [emh, emm] = ev.endTimeMax.split(':').map(Number);
        const eMax = (emh || 0) * 60 + (emm || 0);
        if (eMax > startMin) {
          minEndMin = Math.min(endMin, eMax);
          maxEndMin = Math.min(1440, Math.max(endMin, eMax));
        }
      } else if (ev.durationRangeEnabled && ev.durationMinutesMax) {
        maxEndMin = Math.min(1440, Math.max(endMin, maxStartMin + ev.durationMinutesMax));
      }

      if (ev.startRangeEnabled && maxStartMin > minStartMin && maxEndMin <= maxStartMin) {
        const plannedDur = ev.durationMinutes || (endMin > startMin ? endMin - startMin : 30);
        maxEndMin = Math.min(1440, maxStartMin + plannedDur);
      }

      intervals.push({
        startMin: minStartMin,
        coreStartMin: maxStartMin,
        coreEndMin: minEndMin,
        endMin: maxEndMin,
        isMorningContinuation: false,
      });
    }
  }

  return intervals;
}

export function detectEventConflicts(
  proposed: Partial<CalendarEvent>,
  existingEvents: CalendarEvent[],
  excludeEventId?: string
): EventConflictResult {
  if (proposed.allDay || !proposed.startTime) {
    return { hasConflict: false };
  }

  const baseStart = proposed.startDate ? proposed.startDate.split('T')[0].trim() : new Date().toISOString().split('T')[0];
  const [sy, sm, sd] = baseStart.split('-').map(Number);
  const startDateObj = new Date(sy, sm - 1, sd);

  const isRecurring = proposed.recurrence && proposed.recurrence.frequency !== 'none';
  const daysToCheck = isRecurring ? 60 : 7;
  const datesSet = new Set<string>();

  for (let i = 0; i < daysToCheck; i++) {
    const curr = new Date(startDateObj);
    curr.setDate(startDateObj.getDate() + i);
    const dStr = `${curr.getFullYear()}-${String(curr.getMonth() + 1).padStart(2, '0')}-${String(curr.getDate()).padStart(2, '0')}`;
    if (isOccurringOnDate(proposed as any, dStr)) {
      datesSet.add(dStr);
      if (eventCrossesMidnight(proposed)) {
        datesSet.add(getNextDateStr(dStr));
      }
    }
  }

  if (datesSet.size === 0) {
    datesSet.add(baseStart);
    if (eventCrossesMidnight(proposed)) {
      datesSet.add(getNextDateStr(baseStart));
    }
  }

  const checkDates = Array.from(datesSet).sort();

  for (const dateStr of checkDates) {
    const pIntervals = getDailyEventIntervals(proposed, dateStr);
    if (pIntervals.length === 0) continue;

    for (const existing of existingEvents) {
      if (existing.id === excludeEventId || existing.id === proposed.id) continue;
      if (existing.allDay || !existing.startTime) continue;

      const eIntervals = getDailyEventIntervals(existing, dateStr);
      if (eIntervals.length === 0) continue;

      for (const pInt of pIntervals) {
        for (const eInt of eIntervals) {
          // If the conflict is only with the flexible margin (the one with opacity), it's ok
          // because the UI dynamically adapts the flexible margin around fixed events.
          // Only true collisions where CORE (solid color) times collide are rejected!
          const coreOverlapStart = Math.max(pInt.coreStartMin, eInt.coreStartMin);
          const coreOverlapEnd = Math.min(pInt.coreEndMin, eInt.coreEndMin);

          if (coreOverlapEnd > coreOverlapStart) {
            const eTimeStr = eInt.isMorningContinuation
              ? `00:00 – ${existing.endTime || formatMinutesToString(eInt.coreEndMin)}`
              : `${existing.startTime || ''} – ${existing.endTime || formatMinutesToString(eInt.coreEndMin)}`;

            return {
              hasConflict: true,
              conflictingEvent: existing,
              conflictDate: dateStr,
              conflictMessage: `Conflict detected with "${existing.title}" (${eTimeStr}) on ${dateStr}`,
            };
          }
        }
      }
    }
  }

  return { hasConflict: false };
}

export async function createEvent(eventData: EventInputData): Promise<CalendarEvent> {
  const calendars = await getCalendars();
  const targetCal = await resolveCalendar(eventData.calendarId, calendars);
  const newEvent = buildEventModel({ ...eventData, calendarId: targetCal.id }, targetCal.id);

  if (!eventData.skipConflictCheck) {
    const existingEvents = await dbService.getAll<CalendarEvent>('events');
    const conflict = detectEventConflicts(newEvent, existingEvents);
    if (conflict.hasConflict) {
      throw new Error(
        `COLLISION_DETECTED: ${conflict.conflictMessage}. Schedule was not accepted and requires adjustment.`
      );
    }
  }

  await dbService.put('events', newEvent);
  return newEvent;
}

export async function createEventsBatch(
  events: EventInputData[]
): Promise<CalendarEvent[]> {
  const calendars = await getCalendars();
  const existingEvents = await dbService.getAll<CalendarEvent>('events');
  const created: CalendarEvent[] = [];

  for (let i = 0; i < events.length; i++) {
    const targetCal = await resolveCalendar(events[i].calendarId, calendars);
    if (!calendars.some(c => c.id === targetCal.id)) {
      calendars.push(targetCal);
    }
    const newEvent = buildEventModel({ ...events[i], calendarId: targetCal.id }, targetCal.id, i);

    if (!events[i].skipConflictCheck) {
      const conflict = detectEventConflicts(newEvent, [...existingEvents, ...created]);
      if (conflict.hasConflict) {
        throw new Error(
          `COLLISION_DETECTED: Event "${newEvent.title}" on ${conflict.conflictDate} conflicts with existing schedule. ${conflict.conflictMessage}. Batch was not accepted and requires adjustment.`
        );
      }
    }

    await dbService.put('events', newEvent);
    created.push(newEvent);
  }

  return created;
}

export async function updateEvent(
  id: string,
  updates: EventInputData
): Promise<CalendarEvent | null> {
  const event = await dbService.get<CalendarEvent>('events', id);
  if (!event) return null;

  const startDate = updates.date || updates.startDate || event.startDate;
  let resolvedCalId = event.calendarId;
  if (updates.calendarId !== undefined) {
    const calendars = await getCalendars();
    const targetCal = await resolveCalendar(updates.calendarId, calendars);
    resolvedCalId = targetCal.id;
  }

  const updated: CalendarEvent = {
    ...event,
    ...updates,
    startDate: startDate.split('T')[0].trim(),
    title: updates.title !== undefined ? updates.title : event.title,
    description: updates.description !== undefined ? updates.description : event.description,
    startTime: updates.startTime !== undefined ? updates.startTime : event.startTime,
    endTime: updates.endTime !== undefined ? updates.endTime : event.endTime,
    color: updates.color !== undefined ? updates.color : event.color,
    allDay: updates.allDay !== undefined ? !!updates.allDay : event.allDay,
    calendarId: resolvedCalId,
    startRangeEnabled: updates.startRangeEnabled !== undefined ? !!updates.startRangeEnabled : event.startRangeEnabled,
    startDateMax: updates.startDateMax !== undefined ? updates.startDateMax : event.startDateMax,
    startTimeMax: updates.startTimeMax !== undefined ? updates.startTimeMax : event.startTimeMax,
    endDate: updates.endDate !== undefined ? updates.endDate : event.endDate,
    deadlineRangeEnabled: updates.deadlineRangeEnabled !== undefined ? !!updates.deadlineRangeEnabled : event.deadlineRangeEnabled,
    endDateMax: updates.endDateMax !== undefined ? updates.endDateMax : event.endDateMax,
    endTimeMax: updates.endTimeMax !== undefined ? updates.endTimeMax : event.endTimeMax,
    durationMinutes: updates.durationMinutes !== undefined ? updates.durationMinutes : event.durationMinutes,
    durationRangeEnabled: updates.durationRangeEnabled !== undefined ? !!updates.durationRangeEnabled : event.durationRangeEnabled,
    durationMinutesMax: updates.durationMinutesMax !== undefined ? updates.durationMinutesMax : event.durationMinutesMax,
    labels: updates.labels !== undefined ? updates.labels : event.labels,
  };

  if (!updates.skipConflictCheck) {
    const existingEvents = await dbService.getAll<CalendarEvent>('events');
    const conflict = detectEventConflicts(updated, existingEvents, id);
    if (conflict.hasConflict) {
      throw new Error(
        `COLLISION_DETECTED: ${conflict.conflictMessage}. Update was not accepted and requires adjustment.`
      );
    }
  }

  // Handle recurrence updates
  if (updates.recurrenceFrequency !== undefined) {
    const freq = updates.recurrenceFrequency as RecurrenceFrequency;
    if (freq === 'none') {
      updated.recurrence = undefined;
    } else {
      const [y, m, d] = startDate.split('-').map(Number);
      const startObj = new Date(y, m - 1, d);
      updated.recurrence = {
        frequency: freq,
        interval: typeof updates.recurrenceInterval === 'number' ? Math.max(1, updates.recurrenceInterval) : (event.recurrence?.interval || 1),
        daysOfWeek: Array.isArray(updates.daysOfWeek) && updates.daysOfWeek.length > 0
          ? updates.daysOfWeek
          : (event.recurrence?.daysOfWeek || [startObj.getDay()]),
        endRecurrenceDate: updates.endRecurrenceDate || event.recurrence?.endRecurrenceDate,
      };
    }
  } else if (updates.endRecurrenceDate !== undefined && updated.recurrence) {
    updated.recurrence = {
      ...updated.recurrence,
      endRecurrenceDate: updates.endRecurrenceDate,
    };
  }

  await dbService.put('events', updated);
  return updated;
}

export async function deleteEvent(id: string): Promise<boolean> {
  const event = await dbService.get<CalendarEvent>('events', id);
  if (!event) return false;
  await dbService.delete('events', id);
  return true;
}

/**
 * Move multiple events to a target calendar by name or ID.
 * If calendarName is supplied and not found, auto-creates it when createCalendarIfMissing is true.
 */
export async function moveEventsToCalendar(params: {
  eventIds?: string[];
  query?: string;
  calendarName?: string;
  calendarId?: string;
  createCalendarIfMissing?: boolean;
  color?: string;
}): Promise<{ calendar: CalendarCategory; movedEvents: CalendarEvent[] }> {
  const calendars = await getCalendars();
  let targetCal: CalendarCategory | undefined = undefined;

  if (params.calendarId) {
    targetCal = calendars.find(c => c.id === params.calendarId);
  }

  if (!targetCal && params.calendarName) {
    const norm = params.calendarName.trim().toLowerCase();
    targetCal = calendars.find(c => c.name.trim().toLowerCase() === norm);

    if (!targetCal && (params.createCalendarIfMissing ?? true)) {
      targetCal = await createCalendar(
        params.calendarName.trim(),
        params.color || '#8e24aa'
      );
    }
  }

  if (!targetCal) {
    throw new Error(
      `Target calendar "${params.calendarName || params.calendarId}" could not be found or created.`
    );
  }

  const allEvents = await dbService.getAll<CalendarEvent>('events');
  let eventsToMove: CalendarEvent[] = [];

  if (params.eventIds && params.eventIds.length > 0) {
    const idSet = new Set(params.eventIds);
    eventsToMove = allEvents.filter(e => idSet.has(e.id));
  } else if (params.query && params.query.trim()) {
    const q = params.query.toLowerCase().trim();
    // Match titles or descriptions or keywords like 'class', 'kuliah', etc.
    eventsToMove = allEvents.filter(e =>
      e.title.toLowerCase().includes(q) ||
      (e.description && e.description.toLowerCase().includes(q))
    );
  } else {
    // If no specific query and target is University/College, match university classes or all existing events
    eventsToMove = allEvents;
  }

  const moved: CalendarEvent[] = [];
  for (const ev of eventsToMove) {
    const updated: CalendarEvent = {
      ...ev,
      calendarId: targetCal.id,
      color: params.color || ev.color || targetCal.color,
    };
    await dbService.put('events', updated);
    moved.push(updated);
  }

  return { calendar: targetCal, movedEvents: moved };
}
