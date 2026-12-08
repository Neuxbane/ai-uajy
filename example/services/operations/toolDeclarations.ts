import { FunctionDeclaration, Type } from '@google/genai';

export const TIMELINE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  // 1. Overview
  {
    name: 'getOverview',
    description: 'Get an overview of current system date, active task count, available lists, calendars, and categories.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },

  // 2. Calendar Management
  {
    name: 'getCalendars',
    description: 'List all calendar categories available in the workspace (e.g. My Calendar, University, Work).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'createCalendar',
    description: 'Create a new calendar category (e.g. "University", "Exams", "Personal", "Work") with custom color.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Calendar name (e.g. "University", "Personal", "Work")' },
        color: { type: Type.STRING, description: 'Hex color code (e.g. "#8e24aa" Purple, "#039be5" Blue, "#33b679" Green)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'updateCalendar',
    description: 'Update an existing calendar name, color, or visibility.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        calendarId: { type: Type.STRING, description: 'ID of the calendar to update' },
        name: { type: Type.STRING, description: 'New name for the calendar' },
        color: { type: Type.STRING, description: 'New hex color code' },
        visible: { type: Type.BOOLEAN, description: 'Whether calendar is visible on view' },
      },
      required: ['calendarId'],
    },
  },
  {
    name: 'deleteCalendar',
    description: 'Delete a custom calendar category and all events assigned to it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        calendarId: { type: Type.STRING, description: 'The ID of the calendar to delete' },
      },
      required: ['calendarId'],
    },
  },
  {
    name: 'moveEventsToCalendar',
    description: 'Move multiple existing calendar events to a target calendar. Can find events by keywords/query or event IDs. Automatically creates the target calendar if it does not exist yet when createCalendarIfMissing is true.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        calendarName: { type: Type.STRING, description: 'Target calendar name (e.g. "University"). If calendar does not exist, it will be automatically created.' },
        calendarId: { type: Type.STRING, description: 'Optional explicit target calendar ID if known' },
        query: { type: Type.STRING, description: 'Keyword to search events to move (e.g. "class", "Pembelajaran", "Teknik", or empty to move all matching course events)' },
        eventIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of specific event IDs to move',
        },
        createCalendarIfMissing: { type: Type.BOOLEAN, description: 'Automatically create the target calendar if it does not exist (default true)' },
        color: { type: Type.STRING, description: 'Optional color hex to apply to the calendar and moved events' },
      },
      required: ['calendarName'],
    },
  },

  // 3. Calendar Events
  {
    name: 'getEvents',
    description: 'Query calendar events. Call this FIRST before creating, updating, or scheduling new events or tasks to inspect existing commitments, fixed times, and avoid collisions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        startDate: { type: Type.STRING, description: 'Start date in YYYY-MM-DD format' },
        endDate: { type: Type.STRING, description: 'End date in YYYY-MM-DD format' },
        calendarId: { type: Type.STRING, description: 'Filter by specific calendar category ID' },
        query: { type: Type.STRING, description: 'Optional keyword to search in event title or description' },
      },
    },
  },
  {
    name: 'createEvent',
    description: 'Schedule a single calendar event. Supports weekly/daily recurrence, color coding, calendar assignment, and room/location notes. Always check existing events via getEvents first to verify the proposed time slot is free and avoid collisions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Title of the calendar event' },
        date: { type: Type.STRING, description: 'Event date (first occurrence) in YYYY-MM-DD format' },
        startTime: { type: Type.STRING, description: 'Start time in HH:mm 24h format (e.g. "07:00", "13:00")' },
        endTime: { type: Type.STRING, description: 'End time in HH:mm 24h format (e.g. "09:30", "15:00")' },
        description: { type: Type.STRING, description: 'Room, classroom, lecturer name, or notes' },
        color: { type: Type.STRING, description: 'Hex color code (e.g. "#039be5", "#33b679", "#f6bf26", "#e67c73", "#8e24aa")' },
        calendarId: { type: Type.STRING, description: 'Optional calendar category ID (or calendar name)' },
        allDay: { type: Type.BOOLEAN, description: 'Set true if this is an all-day event' },
        startRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible start time window (earliest to latest start). Can be enabled independently even if end time is fixed.' },
        startTimeMax: { type: Type.STRING, description: 'Latest allowable start time in HH:mm format when startRangeEnabled is true (e.g. "23:00")' },
        startDateMax: { type: Type.STRING, description: 'Latest allowable start date in YYYY-MM-DD format (optional)' },
        deadlineRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible end time / deadline window. Can be enabled independently even if start time is fixed.' },
        endTimeMax: { type: Type.STRING, description: 'Latest allowable end time in HH:mm format when deadlineRangeEnabled is true (e.g. "07:30")' },
        endDateMax: { type: Type.STRING, description: 'Latest allowable end date in YYYY-MM-DD format (optional)' },
        durationRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible duration range' },
        durationMinutes: { type: Type.INTEGER, description: 'Minimum/planned duration in minutes' },
        durationMinutesMax: { type: Type.INTEGER, description: 'Maximum allowable duration in minutes' },
        recurrenceFrequency: { type: Type.STRING, description: 'Repeat frequency: "weekly", "daily", "weekdays", "monthly", "yearly", or "none"' },
        recurrenceInterval: { type: Type.INTEGER, description: 'Repeat interval, default 1 (e.g. every 1 week)' },
        daysOfWeek: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
          description: 'Days of week for weekly recurrence: 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday',
        },
        endRecurrenceDate: { type: Type.STRING, description: 'End recurrence date in YYYY-MM-DD format (e.g. end of academic semester)' },
        labels: { type: Type.OBJECT, description: 'Optional map of custom metadata label categoryId to labelValueId or custom string' },
      },
      required: ['title', 'date', 'startTime', 'endTime'],
    },
  },
  {
    name: 'createEventsBatch',
    description: 'Schedule multiple calendar events in a single batch (e.g. an entire university timetable or weekly routine). Highly recommended for adding semester schedules or timetables all at once. Always check existing events via getEvents first to ensure proposed time slots are free and do not collide with existing commitments.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        events: {
          type: Type.ARRAY,
          description: 'List of events to schedule',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Course/event title (e.g. "Pembelajaran Mendalam (A)")' },
              date: { type: Type.STRING, description: 'Start date (first occurrence) in YYYY-MM-DD format' },
              startTime: { type: Type.STRING, description: 'Start time in HH:mm 24h format (e.g. "07:00", "13:00")' },
              endTime: { type: Type.STRING, description: 'End time in HH:mm 24h format (e.g. "09:30", "15:00")' },
              description: { type: Type.STRING, description: 'Room, building, lecturer, or course details' },
              color: { type: Type.STRING, description: 'Hex color code (e.g. "#039be5", "#33b679", "#f6bf26", "#e67c73", "#8e24aa")' },
              calendarId: { type: Type.STRING, description: 'Optional calendar category ID' },
              allDay: { type: Type.BOOLEAN, description: 'True if full-day event' },
              startRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible start time window (can be enabled independently of end range)' },
              startTimeMax: { type: Type.STRING, description: 'Latest allowable start time in HH:mm format' },
              startDateMax: { type: Type.STRING, description: 'Latest allowable start date in YYYY-MM-DD format' },
              deadlineRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible end time / deadline window (can be enabled independently of start range)' },
              endTimeMax: { type: Type.STRING, description: 'Latest allowable end time in HH:mm format' },
              endDateMax: { type: Type.STRING, description: 'Latest allowable end date in YYYY-MM-DD format' },
              durationRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible duration range' },
              durationMinutes: { type: Type.INTEGER, description: 'Minimum/planned duration in minutes' },
              durationMinutesMax: { type: Type.INTEGER, description: 'Maximum allowable duration in minutes' },
              recurrenceFrequency: { type: Type.STRING, description: 'Repeat frequency: "weekly", "daily", "weekdays", "monthly", or "none"' },
              recurrenceInterval: { type: Type.INTEGER, description: 'Repeat interval, default 1' },
              daysOfWeek: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
                description: 'Days of week: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat',
              },
              endRecurrenceDate: { type: Type.STRING, description: 'End recurrence date in YYYY-MM-DD format (e.g. end of semester date)' },
              labels: { type: Type.OBJECT, description: 'Optional map of custom metadata label categoryId to labelValueId or custom string' },
            },
            required: ['title', 'date', 'startTime', 'endTime'],
          },
        },
      },
      required: ['events'],
    },
  },
  {
    name: 'updateEvent',
    description: 'Update an existing calendar event (modify title, times, dates, start/end range flexibility, room notes, color, calendarId, recurrence rules, or labels).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'The unique ID of the event to update' },
        title: { type: Type.STRING, description: 'New title' },
        date: { type: Type.STRING, description: 'New date in YYYY-MM-DD format' },
        startTime: { type: Type.STRING, description: 'New start time in HH:mm format' },
        endTime: { type: Type.STRING, description: 'New end time in HH:mm format' },
        description: { type: Type.STRING, description: 'New description or room notes' },
        color: { type: Type.STRING, description: 'New hex color code' },
        calendarId: { type: Type.STRING, description: 'Move to a different calendar category ID' },
        allDay: { type: Type.BOOLEAN, description: 'Toggle all-day' },
        startRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible start time window (can be toggled independently of end range)' },
        startTimeMax: { type: Type.STRING, description: 'Latest allowable start time in HH:mm format (e.g. "23:00")' },
        startDateMax: { type: Type.STRING, description: 'Latest allowable start date in YYYY-MM-DD format' },
        deadlineRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible end time / deadline window (can be toggled independently of start range)' },
        endTimeMax: { type: Type.STRING, description: 'Latest allowable end time in HH:mm format (e.g. "07:30")' },
        endDateMax: { type: Type.STRING, description: 'Latest allowable end date in YYYY-MM-DD format' },
        durationRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible duration range' },
        durationMinutes: { type: Type.INTEGER, description: 'Minimum/planned duration in minutes' },
        durationMinutesMax: { type: Type.INTEGER, description: 'Maximum allowable duration in minutes' },
        recurrenceFrequency: { type: Type.STRING, description: 'Repeat frequency: "weekly", "daily", "weekdays", "monthly", or "none"' },
        recurrenceInterval: { type: Type.INTEGER, description: 'Repeat interval' },
        daysOfWeek: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
          description: 'Days of week (0-6)',
        },
        endRecurrenceDate: { type: Type.STRING, description: 'End recurrence date in YYYY-MM-DD format' },
        labels: { type: Type.OBJECT, description: 'Optional map of custom metadata label categoryId to labelValueId or custom string' },
      },
      required: ['eventId'],
    },
  },
  {
    name: 'deleteEvent',
    description: 'Delete a calendar event by its ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'The ID of the event to delete' },
      },
      required: ['eventId'],
    },
  },

  // 4. Task Lists
  {
    name: 'getLists',
    description: 'List all task lists in the workspace (e.g. My Tasks, University, Work).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'createList',
    description: 'Create a new task list with custom name and color.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Name of the task list' },
        color: { type: Type.STRING, description: 'Hex color for list indicator (e.g. "#039be5", "#8e24aa")' },
      },
      required: ['name'],
    },
  },
  {
    name: 'updateList',
    description: 'Rename or recolor an existing task list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        listId: { type: Type.STRING, description: 'The list ID to update' },
        name: { type: Type.STRING, description: 'New name for the list' },
        color: { type: Type.STRING, description: 'New color code' },
      },
      required: ['listId'],
    },
  },
  {
    name: 'deleteList',
    description: 'Delete a task list and all tasks contained within it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        listId: { type: Type.STRING, description: 'The list ID to delete' },
      },
      required: ['listId'],
    },
  },

  // 5. Tasks
  {
    name: 'getTasks',
    description: 'Query and list tasks from the user timeline task manager. Call this FIRST before creating subtasks, breaking down tasks, or scheduling tasks to inspect existing tasks, parent tasks, deadlines, and avoid duplicate creation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional text query to filter task titles or notes' },
        status: { type: Type.STRING, description: 'Filter by status: "all", "active", or "completed"' },
        listId: { type: Type.STRING, description: 'Optional list ID to filter tasks in a specific list' },
        parentTaskId: { type: Type.STRING, description: 'Optional parent task ID to find subtasks of a task, or "root" for top-level tasks only' },
      },
    },
  },
  {
    name: 'createTask',
    description: 'Create a new task or subtask with optional deadline, flexible start/due windows, duration estimate, notes, and list assignment. Set parentTaskId to nest as a subtask under an existing task. Always check existing tasks via getTasks first to find parent tasks or avoid duplicates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Title of the task' },
        notes: { type: Type.STRING, description: 'Optional description or notes for the task' },
        parentTaskId: { type: Type.STRING, description: 'Optional parent task ID. If provided, creates this task as a subtask nested under the parent task.' },
        startDate: { type: Type.STRING, description: 'Earliest start date in YYYY-MM-DD format' },
        startTime: { type: Type.STRING, description: 'Earliest start time in HH:mm format' },
        startRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible start time window' },
        startDateMax: { type: Type.STRING, description: 'Latest allowable start date in YYYY-MM-DD format' },
        startTimeMax: { type: Type.STRING, description: 'Latest allowable start time in HH:mm format' },
        dueDate: { type: Type.STRING, description: 'Due date / deadline in YYYY-MM-DD format (e.g. 2026-09-12)' },
        dueTime: { type: Type.STRING, description: 'Due time in HH:mm 24-hour format (e.g. 14:30)' },
        deadlineRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible due date / deadline window' },
        dueDateMax: { type: Type.STRING, description: 'Latest allowable due date in YYYY-MM-DD format' },
        dueTimeMax: { type: Type.STRING, description: 'Latest allowable due time in HH:mm format' },
        estimatedTime: { type: Type.STRING, description: 'Estimated duration (e.g. "30 mins", "1 hour", "2h")' },
        durationRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible duration range' },
        durationMinutes: { type: Type.INTEGER, description: 'Minimum/planned duration in minutes' },
        durationMinutesMax: { type: Type.INTEGER, description: 'Maximum allowable duration in minutes' },
        estimatedTimeMax: { type: Type.STRING, description: 'Maximum estimated duration string' },
        listId: { type: Type.STRING, description: 'Optional list ID to place the task into' },
        starred: { type: Type.BOOLEAN, description: 'Mark as starred/important' },
        labels: { type: Type.OBJECT, description: 'Optional map of custom metadata label categoryId to labelValueId or custom string' },
        conditionals: { type: Type.ARRAY, items: { type: Type.OBJECT }, description: 'Appearance & scheduling conditions (supports OR, AND, NOT). Restricts task to only appear inside specific events, calendars, or event labels. Top-level rules default to OR (task can appear if ANY rule matches, no OR wrapper block needed). For composite requirements, use blockType: "and" (Group) or "not". If omitted or empty, task appears during open free time. Examples: [{ targetType: "event", targetName: "Work (Morning)" }, { targetType: "event", targetName: "Work (Afternoon)" }].' },
      },
      required: ['title'],
    },
  },
  {
    name: 'createTasksBatch',
    description: 'Create multiple tasks or subtasks at once (e.g. checklist, homework, course items, or subtasks under a parent task). Always check existing tasks via getTasks first to find parent tasks and verify existing subtasks to avoid duplicate creation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Task title' },
              notes: { type: Type.STRING, description: 'Notes' },
              parentTaskId: { type: Type.STRING, description: 'Optional parent task ID to nest as a subtask' },
              startDate: { type: Type.STRING, description: 'Start date (YYYY-MM-DD)' },
              startTime: { type: Type.STRING, description: 'Start time (HH:mm)' },
              startRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible start time window' },
              startDateMax: { type: Type.STRING, description: 'Latest allowable start date' },
              startTimeMax: { type: Type.STRING, description: 'Latest allowable start time' },
              dueDate: { type: Type.STRING, description: 'Due date (YYYY-MM-DD)' },
              dueTime: { type: Type.STRING, description: 'Due time (HH:mm)' },
              deadlineRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible due date / deadline window' },
              dueDateMax: { type: Type.STRING, description: 'Latest allowable due date' },
              dueTimeMax: { type: Type.STRING, description: 'Latest allowable due time' },
              estimatedTime: { type: Type.STRING, description: 'Estimated time (e.g. "30 mins", "1 hour")' },
              durationRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible duration range for estimation' },
              estimatedTimeMax: { type: Type.STRING, description: 'Maximum estimated duration (e.g. "2 hours") when durationRangeEnabled is true' },
              durationMinutes: { type: Type.INTEGER, description: 'Duration in minutes' },
              durationMinutesMax: { type: Type.INTEGER, description: 'Max duration in minutes' },
              listId: { type: Type.STRING, description: 'List ID' },
              starred: { type: Type.BOOLEAN, description: 'Starred flag' },
              labels: { type: Type.OBJECT, description: 'Optional map of custom metadata label categoryId to labelValueId or custom string' },
              conditionals: { type: Type.ARRAY, items: { type: Type.OBJECT }, description: 'Appearance & scheduling conditions (supports OR, AND, NOT). Restricts task to only appear inside specific events, calendars, or event labels. Top-level rules default to OR (task appears if ANY rule matches, no OR wrapper block needed). For composite requirements, use blockType: "and" (Group) or "not". If omitted or empty, task appears during open free time. Examples: [{ targetType: "event", targetName: "Work (Morning)" }, { targetType: "event", targetName: "Work (Afternoon)" }].' },
            },
            required: ['title'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  {
    name: 'updateTask',
    description: 'Update an existing task title, notes, parentTaskId (nesting under parent), dueDate, dueTime, start/deadline ranges, estimatedTime, labels, or conditionals.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'The unique ID of the task to update' },
        title: { type: Type.STRING, description: 'New title for the task' },
        notes: { type: Type.STRING, description: 'New notes/description for the task' },
        parentTaskId: { type: Type.STRING, description: 'Parent task ID to convert into a subtask, or empty string to detach from parent' },
        startDate: { type: Type.STRING, description: 'New start date in YYYY-MM-DD format' },
        startTime: { type: Type.STRING, description: 'New start time in HH:mm format' },
        startRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible start time window' },
        startDateMax: { type: Type.STRING, description: 'Latest allowable start date in YYYY-MM-DD format' },
        startTimeMax: { type: Type.STRING, description: 'Latest allowable start time in HH:mm format' },
        dueDate: { type: Type.STRING, description: 'New due date in YYYY-MM-DD format' },
        dueTime: { type: Type.STRING, description: 'New due time in HH:mm format' },
        deadlineRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible due date / deadline window' },
        dueDateMax: { type: Type.STRING, description: 'Latest allowable due date in YYYY-MM-DD format' },
        dueTimeMax: { type: Type.STRING, description: 'Latest allowable due time in HH:mm format' },
        estimatedTime: { type: Type.STRING, description: 'New estimated duration (e.g. "1 hour")' },
        durationRangeEnabled: { type: Type.BOOLEAN, description: 'Enable flexible duration range for estimation' },
        estimatedTimeMax: { type: Type.STRING, description: 'Maximum estimated duration (e.g. "2 hours") when durationRangeEnabled is true' },
        durationMinutes: { type: Type.INTEGER, description: 'Duration in minutes' },
        durationMinutesMax: { type: Type.INTEGER, description: 'Max duration in minutes' },
        completed: { type: Type.BOOLEAN, description: 'Mark task as completed or incomplete' },
        starred: { type: Type.BOOLEAN, description: 'Mark as starred' },
        listId: { type: Type.STRING, description: 'Move to a different task list' },
        labels: { type: Type.OBJECT, description: 'Map of label categoryId to labelValueId or custom string (e.g. { [difficultyCategoryId]: easyValueId })' },
        conditionals: { type: Type.ARRAY, items: { type: Type.OBJECT }, description: 'Appearance & scheduling conditions (supports OR, AND, NOT). Restricts task to only appear inside specific events, calendars, or event labels. Top-level rules default to OR (task appears if ANY rule matches, no OR wrapper block needed). For composite requirements, use blockType: "and" (Group) or "not". If empty, appears in free time. Examples: [{ targetType: "event", targetName: "Work (Morning)" }, { targetType: "event", targetName: "Work (Afternoon)" }].' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'toggleTask',
    description: 'Mark a task as completed or active/uncompleted.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'The task ID' },
        completed: { type: Type.BOOLEAN, description: 'True to mark completed, false to mark incomplete' },
      },
      required: ['taskId', 'completed'],
    },
  },
  {
    name: 'deleteTask',
    description: 'Delete a task and its subtasks by ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'The ID of the task to delete' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'moveTasksToList',
    description: 'Move multiple tasks into a specific task list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of task IDs to move',
        },
        targetListId: { type: Type.STRING, description: 'The destination list ID' },
      },
      required: ['taskIds', 'targetListId'],
    },
  },
  {
    name: 'checkProblemTasks',
    description: 'Audit and check for problematic tasks, impossible schedules, overdue deadlines, missing slots, or prerequisite bottlenecks. Returns all problem tasks with warning levels (critical vs warning), specific diagnostic reasons, and current task constraints.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filter: {
          type: Type.STRING,
          description: 'Optional filter: "all" (default), "overdue" (past deadline), "impossible" (no open scheduling slot or critical conflicts), "tight" (tight deadline buffer)',
        },
      },
    },
  },

  // 6. Meta Label Categories
  {
    name: 'getLabelCategories',
    description: 'Get all hierarchical meta-label categories and subgroups (tags, point systems, and units).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'createLabelCategory',
    description: 'Create a new root or nested metadata category (e.g. "Difficulty", "Credits", "Course Type") with optional initial sublabels (e.g. ["Easy", "Medium", "Hard"]). Sublabels are generic first-class child categories and can also have their own sublabels (arbitrary nesting depth).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Category name (e.g. "Difficulty", "Status", "Academic")' },
        color: { type: Type.STRING, description: 'Color hex code (e.g. "#039be5")' },
        type: { type: Type.STRING, description: 'Type: "label", "number", or "text"' },
        unit: { type: Type.STRING, description: 'Unit (e.g. "pts", "credits", "hours")' },
        parentId: { type: Type.STRING, description: 'Optional parent category ID or parent category name for creating nested subcategories at any depth' },
        values: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional initial list of sublabels to create under this category (e.g. ["Easy", "Medium", "Hard"])',
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'addSublabel',
    description: 'Add a sublabel / child category (e.g. "Easy", "Medium", "Hard") under any existing category or subcategory (generic multi-nested tree).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        parentCategoryNameOrId: { type: Type.STRING, description: 'The parent category ID or parent category name (e.g. "Difficulty", "Status")' },
        name: { type: Type.STRING, description: 'The sublabel name to create' },
        color: { type: Type.STRING, description: 'Optional color hex code' },
        type: { type: Type.STRING, description: 'Optional type: "label", "number", or "text"' },
        unit: { type: Type.STRING, description: 'Optional unit if number type' },
        sublabels: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional nested sublabels to create under this new sublabel (multi-level nesting)',
        },
      },
      required: ['parentCategoryNameOrId', 'name'],
    },
  },
  {
    name: 'addLabelValue',
    description: 'Add a sublabel / option value (e.g. "Easy", "Medium", "Hard") to an existing root label category (e.g. "Difficulty").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        categoryId: { type: Type.STRING, description: 'The parent category ID (or category name)' },
        valueName: { type: Type.STRING, description: 'The sublabel/option name (e.g. "Easy", "Medium", "Hard")' },
        color: { type: Type.STRING, description: 'Optional color hex code (e.g. "#34a853")' },
        numericValue: { type: Type.NUMBER, description: 'Optional numeric weight or points' },
      },
      required: ['categoryId', 'valueName'],
    },
  },
  {
    name: 'deleteLabelCategory',
    description: 'Delete a custom label category and unlink its references from tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        categoryId: { type: Type.STRING, description: 'The category ID to delete' },
      },
      required: ['categoryId'],
    },
  },
];
