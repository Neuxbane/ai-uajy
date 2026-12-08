import { dbService } from '../../db/indexeddb';
import { CalendarCategory, CalendarEvent } from '../../types';

export async function getCalendars(): Promise<CalendarCategory[]> {
  return await dbService.getAll<CalendarCategory>('calendars');
}

export async function createCalendar(
  name: string,
  color: string = '#8e24aa'
): Promise<CalendarCategory> {
  const newCal: CalendarCategory = {
    id: `cal-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    name: name.trim() || 'Untitled Calendar',
    color,
    visible: true,
    isDefault: false,
  };

  await dbService.put('calendars', newCal);
  return newCal;
}

export async function updateCalendar(
  id: string,
  updates: Partial<CalendarCategory>
): Promise<CalendarCategory | null> {
  const cal = await dbService.get<CalendarCategory>('calendars', id);
  if (!cal) return null;

  const updated: CalendarCategory = { ...cal, ...updates };
  await dbService.put('calendars', updated);
  return updated;
}

export async function deleteCalendar(
  id: string
): Promise<{ success: boolean; deletedEventsCount: number }> {
  const cal = await dbService.get<CalendarCategory>('calendars', id);
  if (!cal || cal.isDefault) {
    return { success: false, deletedEventsCount: 0 };
  }

  await dbService.delete('calendars', id);

  // Delete all events belonging to this calendar
  const allEvents = await dbService.getAll<CalendarEvent>('events');
  const toDelete = allEvents.filter(e => e.calendarId === id);
  for (const ev of toDelete) {
    await dbService.delete('events', ev.id);
  }

  return { success: true, deletedEventsCount: toDelete.length };
}

export async function toggleCalendarVisibility(
  id: string
): Promise<CalendarCategory | null> {
  const cal = await dbService.get<CalendarCategory>('calendars', id);
  if (!cal) return null;

  const updated: CalendarCategory = { ...cal, visible: !cal.visible };
  await dbService.put('calendars', updated);
  return updated;
}
