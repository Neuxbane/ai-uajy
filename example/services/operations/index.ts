import {
  getCalendars,
  createCalendar,
  updateCalendar,
  deleteCalendar,
  toggleCalendarVisibility,
} from './calendarOperations';
import {
  getEvents,
  createEvent,
  createEventsBatch,
  updateEvent,
  deleteEvent,
  moveEventsToCalendar,
  EventInputData,
} from './eventOperations';
import {
  getLists,
  createList,
  updateList,
  deleteList,
} from './listOperations';
import {
  getTasks,
  createTask,
  createTasksBatch,
  updateTask,
  toggleTask,
  toggleTaskStar,
  deleteTask,
  moveTasksToList,
  checkProblemTasks,
} from './taskOperations';
import {
  getLabelCategories,
  createLabelCategory,
  updateLabelCategory,
  deleteLabelCategory,
  addValueToCategory,
  deleteValueFromCategory,
  reorderCategories,
  reorderValues,
  addSublabel,
  addSubcategory,
} from './labelOperations';
import { TIMELINE_TOOL_DECLARATIONS } from './toolDeclarations';
import { Task, TaskList, CalendarCategory, MetaLabelCategory } from '../../types';

export * from './calendarOperations';
export * from './eventOperations';
export * from './listOperations';
export * from './taskOperations';
export * from './labelOperations';
export * from './toolDeclarations';

export async function getOverview(): Promise<{
  currentDate: string;
  activeTaskCount: number;
  lists: { id: string; name: string }[];
  calendars: { id: string; name: string }[];
  categories: { id: string; name: string; type?: string }[];
}> {
  const [tasks, lists, calendars, labelCategories] = await Promise.all([
    getTasks(),
    getLists(),
    getCalendars(),
    getLabelCategories(),
  ]);
  const activeTasks = tasks.filter(t => !t.completed);

  return {
    currentDate: new Date().toISOString().split('T')[0],
    activeTaskCount: activeTasks.length,
    lists: lists.map(l => ({ id: l.id, name: l.name })),
    calendars: calendars.map(c => ({ id: c.id, name: c.name })),
    categories: labelCategories.map(c => ({ id: c.id, name: c.name, type: c.type })),
  };
}

/**
 * Unified execution router for AI tool calls.
 * Dispatches action names directly to modular operations.
 */
export async function executeTimelineOperation(
  name: string,
  args: Record<string, unknown>
): Promise<{ summary: string; data: unknown }> {
  switch (name) {
    // 1. Overview
    case 'getOverview': {
      const overview = await getOverview();
      return {
        summary: `Fetched overview (${overview.activeTaskCount} active tasks, ${overview.lists.length} lists, ${overview.calendars.length} calendars)`,
        data: overview,
      };
    }

    // 2. Calendar Management
    case 'getCalendars': {
      const calendars = await getCalendars();
      return {
        summary: `Found ${calendars.length} calendars`,
        data: calendars.map(c => ({ id: c.id, name: c.name, color: c.color, visible: c.visible })),
      };
    }

    case 'createCalendar': {
      const nameStr = (args.name as string) || 'New Calendar';
      const color = (args.color as string) || '#8e24aa';
      const created = await createCalendar(nameStr, color);
      return {
        summary: `Created calendar "${created.name}"`,
        data: { id: created.id, name: created.name, color: created.color },
      };
    }

    case 'updateCalendar': {
      const calId = args.calendarId as string;
      const updated = await updateCalendar(calId, args as Partial<CalendarCategory>);
      if (!updated) {
        return { summary: `Calendar ${calId} not found`, data: { error: 'Calendar not found' } };
      }
      return {
        summary: `Updated calendar "${updated.name}"`,
        data: { id: updated.id, name: updated.name, color: updated.color, visible: updated.visible },
      };
    }

    case 'deleteCalendar': {
      const calId = args.calendarId as string;
      const res = await deleteCalendar(calId);
      if (!res.success) {
        return { summary: `Cannot delete default or non-existent calendar ${calId}`, data: { success: false } };
      }
      return {
        summary: `Deleted calendar ${calId} (removed ${res.deletedEventsCount} events)`,
        data: { success: true, calId, deletedEventsCount: res.deletedEventsCount },
      };
    }

    case 'moveEventsToCalendar': {
      const res = await moveEventsToCalendar({
        calendarName: args.calendarName as string,
        calendarId: args.calendarId as string,
        query: args.query as string,
        eventIds: args.eventIds as string[],
        createCalendarIfMissing: args.createCalendarIfMissing !== false,
        color: args.color as string,
      });
      return {
        summary: `Moved ${res.movedEvents.length} events to calendar "${res.calendar.name}"`,
        data: {
          calendarId: res.calendar.id,
          calendarName: res.calendar.name,
          movedEventsCount: res.movedEvents.length,
          movedEvents: res.movedEvents.map(e => ({ id: e.id, title: e.title, date: e.startDate })),
        },
      };
    }

    // 3. Calendar Events
    case 'getEvents': {
      const events = await getEvents({
        startDate: args.startDate as string,
        endDate: args.endDate as string,
        query: args.query as string,
        calendarId: args.calendarId as string,
      });
      return {
        summary: `Found ${events.length} calendar events`,
        data: events.map(e => ({
          id: e.id,
          title: e.title,
          date: e.startDate,
          startTime: e.startTime,
          endTime: e.endTime,
          startRangeEnabled: e.startRangeEnabled,
          startTimeMax: e.startTimeMax,
          startDateMax: e.startDateMax,
          deadlineRangeEnabled: e.deadlineRangeEnabled,
          endTimeMax: e.endTimeMax,
          endDateMax: e.endDateMax,
          durationRangeEnabled: e.durationRangeEnabled,
          durationMinutes: e.durationMinutes,
          durationMinutesMax: e.durationMinutesMax,
          description: e.description,
          color: e.color,
          calendarId: e.calendarId,
          recurrence: e.recurrence,
          allDay: e.allDay,
        })),
      };
    }

    case 'createEvent': {
      try {
        const created = await createEvent(args as EventInputData);
        const recurText = created.recurrence
          ? ` (repeats ${created.recurrence.frequency} until ${created.recurrence.endRecurrenceDate || 'indefinitely'})`
          : '';
        const rangeText = created.startRangeEnabled || created.deadlineRangeEnabled
          ? ` [Range: start ${created.startTime}-${created.startTimeMax || 'any'}, end ${created.endTime}-${created.endTimeMax || 'any'}]`
          : '';
        return {
          summary: `Scheduled "${created.title}" on ${created.startDate} at ${created.startTime}${recurText}${rangeText}`,
          data: {
            id: created.id,
            title: created.title,
            date: created.startDate,
            startTime: created.startTime,
            endTime: created.endTime,
            startRangeEnabled: created.startRangeEnabled,
            startTimeMax: created.startTimeMax,
            startDateMax: created.startDateMax,
            deadlineRangeEnabled: created.deadlineRangeEnabled,
            endTimeMax: created.endTimeMax,
            endDateMax: created.endDateMax,
            durationRangeEnabled: created.durationRangeEnabled,
            durationMinutes: created.durationMinutes,
            durationMinutesMax: created.durationMinutesMax,
            recurrence: created.recurrence,
            color: created.color,
            calendarId: created.calendarId,
          },
        };
      } catch (err: any) {
        if (err.message?.includes('COLLISION_DETECTED')) {
          const cleanMsg = err.message.replace('COLLISION_DETECTED: ', '');
          return {
            summary: `Schedule rejected: ${cleanMsg}`,
            data: {
              success: false,
              error: 'COLLISION_DETECTED',
              message: cleanMsg,
            },
          };
        }
        throw err;
      }
    }

    case 'createEventsBatch': {
      try {
        const rawEvents = (args.events as EventInputData[]) || [];
        const created = await createEventsBatch(rawEvents);
        return {
          summary: `Batch scheduled ${created.length} calendar events with weekly recurrence and color-coding`,
          data: created.map(e => ({
            id: e.id,
            title: e.title,
            date: e.startDate,
            startTime: e.startTime,
            endTime: e.endTime,
            startRangeEnabled: e.startRangeEnabled,
            startTimeMax: e.startTimeMax,
            deadlineRangeEnabled: e.deadlineRangeEnabled,
            endTimeMax: e.endTimeMax,
            durationRangeEnabled: e.durationRangeEnabled,
            recurrence: e.recurrence,
            color: e.color,
            calendarId: e.calendarId,
          })),
        };
      } catch (err: any) {
        if (err.message?.includes('COLLISION_DETECTED')) {
          const cleanMsg = err.message.replace('COLLISION_DETECTED: ', '');
          return {
            summary: `Batch schedule rejected: ${cleanMsg}`,
            data: {
              success: false,
              error: 'COLLISION_DETECTED',
              message: cleanMsg,
            },
          };
        }
        throw err;
      }
    }

    case 'updateEvent': {
      try {
        const eventId = args.eventId as string;
        const updated = await updateEvent(eventId, args as EventInputData);
        if (!updated) {
          return { summary: `Event ${eventId} not found`, data: { error: 'Event not found' } };
        }
        const rangeInfo = updated.startRangeEnabled || updated.deadlineRangeEnabled
          ? ` with flexible range (start ${updated.startTime}-${updated.startTimeMax || 'any'}, end ${updated.endTime}-${updated.endTimeMax || 'any'})`
          : '';
        return {
          summary: `Updated event "${updated.title}"${rangeInfo}`,
          data: {
            id: updated.id,
            title: updated.title,
            date: updated.startDate,
            startTime: updated.startTime,
            endTime: updated.endTime,
            startRangeEnabled: updated.startRangeEnabled,
            startTimeMax: updated.startTimeMax,
            startDateMax: updated.startDateMax,
            deadlineRangeEnabled: updated.deadlineRangeEnabled,
            endTimeMax: updated.endTimeMax,
            endDateMax: updated.endDateMax,
            durationRangeEnabled: updated.durationRangeEnabled,
            durationMinutes: updated.durationMinutes,
            durationMinutesMax: updated.durationMinutesMax,
            calendarId: updated.calendarId,
            recurrence: updated.recurrence,
          },
        };
      } catch (err: any) {
        if (err.message?.includes('COLLISION_DETECTED')) {
          const cleanMsg = err.message.replace('COLLISION_DETECTED: ', '');
          return {
            summary: `Event update rejected: ${cleanMsg}`,
            data: {
              success: false,
              error: 'COLLISION_DETECTED',
              message: cleanMsg,
            },
          };
        }
        throw err;
      }
    }

    case 'deleteEvent': {
      const eventId = args.eventId as string;
      const success = await deleteEvent(eventId);
      return {
        summary: success ? `Deleted event ${eventId}` : `Event ${eventId} not found`,
        data: { success, eventId },
      };
    }

    // 4. Task Lists
    case 'getLists': {
      const lists = await getLists();
      return {
        summary: `Found ${lists.length} task lists`,
        data: lists.map(l => ({ id: l.id, name: l.name, color: l.color })),
      };
    }

    case 'createList': {
      const name = (args.name as string) || 'New List';
      const color = (args.color as string) || '#039be5';
      const created = await createList(name, color);
      return {
        summary: `Created task list "${created.name}"`,
        data: { id: created.id, name: created.name, color: created.color },
      };
    }

    case 'updateList': {
      const listId = args.listId as string;
      const updated = await updateList(listId, args as Partial<TaskList>);
      if (!updated) {
        return { summary: `List ${listId} not found`, data: { error: 'List not found' } };
      }
      return {
        summary: `Updated task list "${updated.name}"`,
        data: { id: updated.id, name: updated.name, color: updated.color },
      };
    }

    case 'deleteList': {
      const listId = args.listId as string;
      const res = await deleteList(listId);
      if (!res.success) {
        return { summary: `Cannot delete default or non-existent list ${listId}`, data: { success: false } };
      }
      return {
        summary: `Deleted task list ${listId} (removed ${res.deletedTasksCount} tasks)`,
        data: { success: true, listId, deletedTasksCount: res.deletedTasksCount },
      };
    }

    // 5. Tasks
    case 'getTasks': {
      const tasks = await getTasks({
        query: args.query as string,
        status: args.status as 'all' | 'active' | 'completed',
        listId: args.listId as string,
        parentTaskId: args.parentTaskId as string,
      });
      return {
        summary: `Found ${tasks.length} tasks`,
        data: tasks.map(t => ({
          id: t.id,
          title: t.title,
          parentTaskId: t.parentTaskId,
          startDate: t.startDate,
          startTime: t.startTime,
          startRangeEnabled: t.startRangeEnabled,
          startDateMax: t.startDateMax,
          startTimeMax: t.startTimeMax,
          dueDate: t.dueDate,
          dueTime: t.dueTime,
          deadlineRangeEnabled: t.deadlineRangeEnabled,
          dueDateMax: t.dueDateMax,
          dueTimeMax: t.dueTimeMax,
          estimatedTime: t.estimatedTime,
          durationRangeEnabled: t.durationRangeEnabled,
          durationMinutes: t.durationMinutes,
          durationMinutesMax: t.durationMinutesMax,
          completed: t.completed,
          starred: t.starred,
          notes: t.notes,
          listId: t.listId,
        })),
      };
    }

    case 'createTask': {
      try {
        const created = await createTask(args as Partial<Task>);
        const typeLabel = created.parentTaskId ? 'subtask' : 'task';
        return {
          summary: `Created ${typeLabel} "${created.title}"${created.dueDate ? ` due ${created.dueDate}` : ''}`,
          data: {
            id: created.id,
            title: created.title,
            parentTaskId: created.parentTaskId,
            startDate: created.startDate,
            startTime: created.startTime,
            startRangeEnabled: created.startRangeEnabled,
            startTimeMax: created.startTimeMax,
            dueDate: created.dueDate,
            dueTime: created.dueTime,
            deadlineRangeEnabled: created.deadlineRangeEnabled,
            dueTimeMax: created.dueTimeMax,
            estimatedTime: created.estimatedTime,
            durationRangeEnabled: created.durationRangeEnabled,
            estimatedTimeMax: created.estimatedTimeMax,
            durationMinutes: created.durationMinutes,
            durationMinutesMax: created.durationMinutesMax,
            listId: created.listId,
          },
        };
      } catch (err: any) {
        if (err.message?.includes('INVALID_TASK_CONDITIONAL')) {
          const cleanMsg = err.message.replace('INVALID_TASK_CONDITIONAL: ', '');
          return {
            summary: `Task creation rejected: ${cleanMsg}`,
            data: {
              success: false,
              error: 'INVALID_TASK_CONDITIONAL',
              message: cleanMsg,
            },
          };
        }
        throw err;
      }
    }

    case 'createTasksBatch': {
      try {
        const rawTasks = (args.tasks as Partial<Task>[]) || [];
        const created = await createTasksBatch(rawTasks);
        const subtaskCount = created.filter(t => !!t.parentTaskId).length;
        const typeLabel = subtaskCount === created.length ? 'subtasks' : 'tasks';
        return {
          summary: `Batch created ${created.length} ${typeLabel}`,
          data: created.map(t => ({ 
            id: t.id, 
            title: t.title, 
            listId: t.listId, 
            parentTaskId: t.parentTaskId,
            estimatedTime: t.estimatedTime,
            durationRangeEnabled: t.durationRangeEnabled,
            estimatedTimeMax: t.estimatedTimeMax,
          })),
        };
      } catch (err: any) {
        if (err.message?.includes('INVALID_TASK_CONDITIONAL')) {
          const cleanMsg = err.message.replace('INVALID_TASK_CONDITIONAL: ', '');
          return {
            summary: `Batch task creation rejected: ${cleanMsg}`,
            data: {
              success: false,
              error: 'INVALID_TASK_CONDITIONAL',
              message: cleanMsg,
            },
          };
        }
        throw err;
      }
    }

    case 'updateTask': {
      try {
        const taskId = args.taskId as string;
        const updated = await updateTask(taskId, args as Partial<Task>);
        if (!updated) {
          return { summary: `Task ${taskId} not found`, data: { error: 'Task not found' } };
        }
        return {
          summary: `Updated task "${updated.title}"`,
          data: {
            id: updated.id,
            title: updated.title,
            parentTaskId: updated.parentTaskId,
            startDate: updated.startDate,
            startTime: updated.startTime,
            startRangeEnabled: updated.startRangeEnabled,
            startTimeMax: updated.startTimeMax,
            dueDate: updated.dueDate,
            dueTime: updated.dueTime,
            deadlineRangeEnabled: updated.deadlineRangeEnabled,
            dueTimeMax: updated.dueTimeMax,
            estimatedTime: updated.estimatedTime,
            durationRangeEnabled: updated.durationRangeEnabled,
            estimatedTimeMax: updated.estimatedTimeMax,
            durationMinutes: updated.durationMinutes,
            durationMinutesMax: updated.durationMinutesMax,
            completed: updated.completed,
            listId: updated.listId,
          },
        };
      } catch (err: any) {
        if (err.message?.includes('INVALID_TASK_CONDITIONAL')) {
          const cleanMsg = err.message.replace('INVALID_TASK_CONDITIONAL: ', '');
          return {
            summary: `Task update rejected: ${cleanMsg}`,
            data: {
              success: false,
              error: 'INVALID_TASK_CONDITIONAL',
              message: cleanMsg,
            },
          };
        }
        throw err;
      }
    }

    case 'toggleTask': {
      const taskId = args.taskId as string;
      const completed = !!args.completed;
      const updated = await toggleTask(taskId, completed);
      if (!updated) {
        return { summary: `Task ${taskId} not found`, data: { error: 'Task not found' } };
      }
      return {
        summary: `${completed ? 'Completed' : 'Reopened'} task "${updated.title}"`,
        data: { id: updated.id, title: updated.title, completed: updated.completed },
      };
    }

    case 'deleteTask': {
      const taskId = args.taskId as string;
      const success = await deleteTask(taskId);
      return {
        summary: success ? `Deleted task ${taskId}` : `Task ${taskId} not found`,
        data: { success, taskId },
      };
    }

    case 'moveTasksToList': {
      const taskIds = (args.taskIds as string[]) || [];
      const targetListId = args.targetListId as string;
      const moved = await moveTasksToList(taskIds, targetListId);
      return {
        summary: `Moved ${moved.length} tasks to list ${targetListId}`,
        data: { targetListId, movedCount: moved.length },
      };
    }

    case 'checkProblemTasks': {
      const filter = args.filter as any;
      const report = await checkProblemTasks(filter);
      return {
        summary: report.summary,
        data: report,
      };
    }

    // 6. Meta Label Categories
    case 'getLabelCategories': {
      const categories = await getLabelCategories();
      return {
        summary: `Fetched ${categories.length} categories`,
        data: categories.map(c => ({
          id: c.id,
          name: c.name,
          type: c.type,
          unit: c.unit,
          parentId: c.parentId,
        })),
      };
    }

    case 'createLabelCategory': {
      const name = (args.name as string) || 'New Category';
      const color = (args.color as string) || '#039be5';
      const initialValues = (args.values as any) || (args.initialValues as any);
      const created = await createLabelCategory(
        name,
        color,
        args.type as any,
        args.unit as string,
        (args.parentId || args.parentCategoryNameOrId) as string | null,
        initialValues
      );
      return {
        summary: `Created category "${created.name}"${created.values?.length ? ` with ${created.values.length} sublabels (${created.values.map(v => v.name).join(', ')})` : ''}`,
        data: { id: created.id, name: created.name, type: created.type, parentId: created.parentId, values: created.values },
      };
    }

    case 'addSublabel':
    case 'addSubcategory': {
      const parentCategoryNameOrId = (args.parentCategoryNameOrId || args.categoryId || args.parentId) as string;
      const name = (args.name || args.valueName) as string;
      const color = args.color as string;
      const type = args.type as any;
      const unit = args.unit as string;
      const sublabels = (args.sublabels || args.values) as any;
      const created = await addSublabel(parentCategoryNameOrId, name, color, type, unit, sublabels);
      if (!created) {
        const categories = await getLabelCategories();
        return {
          summary: `Parent category "${parentCategoryNameOrId}" not found`,
          data: { success: false, error: 'PARENT_CATEGORY_NOT_FOUND', availableCategories: categories.map(c => c.name) },
        };
      }
      return {
        summary: `Created sublabel "${created.name}" under parent category`,
        data: created,
      };
    }

    case 'addLabelValue': {
      const categoryId = args.categoryId as string;
      const valueName = args.valueName as string;
      const categories = await getLabelCategories();
      const target = categories.find(c => 
        c.id === categoryId || 
        (c.name && c.name.toLowerCase().trim() === (categoryId || '').toLowerCase().trim())
      );
      if (!target) {
        return {
          summary: `Category "${categoryId}" not found`,
          data: { success: false, error: 'CATEGORY_NOT_FOUND', availableCategories: categories.map(c => c.name) },
        };
      }
      const val = await addValueToCategory(target.id, valueName, args.color as string, args.numericValue as number);
      return {
        summary: `Added sublabel "${valueName}" to "${target.name}"`,
        data: val,
      };
    }

    case 'deleteLabelCategory': {
      const categoryId = args.categoryId as string;
      const success = await deleteLabelCategory(categoryId);
      return {
        summary: success ? `Deleted category ${categoryId}` : `Category ${categoryId} not found`,
        data: { success, categoryId },
      };
    }

    default:
      throw new Error(`Unknown tool operation: "${name}"`);
  }
}
