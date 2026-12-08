import { dbService } from '../../db/indexeddb';
import { Task, CalendarCategory, CalendarEvent, MetaLabelCategory, UserPreferences, DEFAULT_USER_PREFERENCES } from '../../types';
import { getLists } from './listOperations';
import { validateAndNormalizeTaskConditionals } from '../../utils/taskConditionals';
import { calculateCombinatorialAllocations, TaskScheduleWarning } from '../../utils/scheduler';

export async function getTasks(filter?: {
  status?: 'all' | 'active' | 'completed';
  listId?: string;
  query?: string;
  parentTaskId?: string;
}): Promise<Task[]> {
  const allTasks = await dbService.getAll<Task>('tasks');
  let filtered = allTasks;

  if (filter?.status === 'active') {
    filtered = filtered.filter(t => !t.completed);
  } else if (filter?.status === 'completed') {
    filtered = filtered.filter(t => t.completed);
  }

  if (filter?.listId && filter.listId !== 'all') {
    filtered = filtered.filter(t => t.listId === filter.listId);
  }

  if (filter?.parentTaskId) {
    if (filter.parentTaskId === 'root') {
      filtered = filtered.filter(t => !t.parentTaskId);
    } else {
      filtered = filtered.filter(t => t.parentTaskId === filter.parentTaskId);
    }
  }

  if (filter?.query) {
    const q = filter.query.toLowerCase();
    filtered = filtered.filter(
      t => t.title.toLowerCase().includes(q) || (t.notes && t.notes.toLowerCase().includes(q))
    );
  }

  return filtered;
}

export async function createTask(taskData: Partial<Task>): Promise<Task> {
  const lists = await getLists();
  const allTasks = await dbService.getAll<Task>('tasks');
  const defaultListId = lists[0]?.id || 'list-my-tasks';

  if (taskData.conditionals !== undefined && taskData.conditionals !== null) {
    const [calendars, events, labelCategories] = await Promise.all([
      dbService.getAll<CalendarCategory>('calendars'),
      dbService.getAll<CalendarEvent>('events'),
      dbService.getAll<MetaLabelCategory>('labelCategories'),
    ]);
    taskData.conditionals = validateAndNormalizeTaskConditionals(
      taskData.conditionals,
      calendars,
      events,
      labelCategories
    );
  }

  let listId = taskData.listId;
  if (!listId && taskData.parentTaskId) {
    const parent = allTasks.find(t => t.id === taskData.parentTaskId);
    if (parent?.listId) {
      listId = parent.listId;
    }
  }

  const newTask: Task = {
    id: taskData.id || `task-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    title: taskData.title?.trim() || 'Untitled Task',
    notes: taskData.notes,
    startDate: taskData.startDate,
    startTime: taskData.startTime,
    startRangeEnabled: taskData.startRangeEnabled,
    startDateMax: taskData.startDateMax,
    startTimeMax: taskData.startTimeMax,
    dueDate: taskData.dueDate,
    dueTime: taskData.dueTime,
    deadlineRangeEnabled: taskData.deadlineRangeEnabled,
    dueDateMax: taskData.dueDateMax,
    dueTimeMax: taskData.dueTimeMax,
    estimatedTime: taskData.estimatedTime,
    durationMinutes: taskData.durationMinutes,
    durationRangeEnabled: taskData.durationRangeEnabled,
    durationMinutesMax: taskData.durationMinutesMax,
    estimatedTimeMax: taskData.estimatedTimeMax,
    recurrence: taskData.recurrence,
    dependencies: taskData.dependencies,
    fulfillOnce: taskData.fulfillOnce,
    fulfillmentRule: taskData.fulfillmentRule,
    fulfillmentHistory: taskData.fulfillmentHistory,
    isFulfilled: taskData.isFulfilled,
    fulfilledDate: taskData.fulfilledDate,
    completed: false,
    starred: !!taskData.starred,
    listId: listId || defaultListId,
    parentTaskId: taskData.parentTaskId || null,
    labels: taskData.labels || {},
    conditionals: taskData.conditionals,
    order: allTasks.length,
    createdAt: taskData.createdAt || new Date().toISOString(),
  };

  await dbService.put('tasks', newTask);
  return newTask;
}

export async function createTasksBatch(tasksData: Partial<Task>[]): Promise<Task[]> {
  const lists = await getLists();
  const allTasks = await dbService.getAll<Task>('tasks');
  const defaultListId = lists[0]?.id || 'list-my-tasks';
  const created: Task[] = [];

  const [calendars, events, labelCategories] = await Promise.all([
    dbService.getAll<CalendarCategory>('calendars'),
    dbService.getAll<CalendarEvent>('events'),
    dbService.getAll<MetaLabelCategory>('labelCategories'),
  ]);

  for (let i = 0; i < tasksData.length; i++) {
    const data = tasksData[i];

    if (data.conditionals !== undefined && data.conditionals !== null) {
      data.conditionals = validateAndNormalizeTaskConditionals(
        data.conditionals,
        calendars,
        events,
        labelCategories
      );
    }

    let listId = data.listId;
    if (!listId && data.parentTaskId) {
      const parent = allTasks.find(t => t.id === data.parentTaskId) || created.find(t => t.id === data.parentTaskId);
      if (parent?.listId) {
        listId = parent.listId;
      }
    }

    const newTask: Task = {
      id: data.id || `task-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 5)}`,
      title: data.title?.trim() || 'Untitled Task',
      notes: data.notes,
      startDate: data.startDate,
      startTime: data.startTime,
      startRangeEnabled: data.startRangeEnabled,
      startDateMax: data.startDateMax,
      startTimeMax: data.startTimeMax,
      dueDate: data.dueDate,
      dueTime: data.dueTime,
      deadlineRangeEnabled: data.deadlineRangeEnabled,
      dueDateMax: data.dueDateMax,
      dueTimeMax: data.dueTimeMax,
      estimatedTime: data.estimatedTime,
      durationMinutes: data.durationMinutes,
      durationRangeEnabled: data.durationRangeEnabled,
      durationMinutesMax: data.durationMinutesMax,
      estimatedTimeMax: data.estimatedTimeMax,
      recurrence: data.recurrence,
      dependencies: data.dependencies,
      fulfillOnce: data.fulfillOnce,
      fulfillmentRule: data.fulfillmentRule,
      fulfillmentHistory: data.fulfillmentHistory,
      isFulfilled: data.isFulfilled,
      fulfilledDate: data.fulfilledDate,
      completed: !!data.completed,
      starred: !!data.starred,
      listId: listId || defaultListId,
      parentTaskId: data.parentTaskId || null,
      labels: data.labels || {},
      conditionals: data.conditionals,
      order: allTasks.length + i,
      createdAt: data.createdAt || new Date().toISOString(),
    };

    await dbService.put('tasks', newTask);
    created.push(newTask);
  }

  return created;
}

export async function updateTask(
  id: string,
  updates: Partial<Task>
): Promise<Task | null> {
  const task = await dbService.get<Task>('tasks', id);
  if (!task) return null;

  if (updates.conditionals !== undefined && updates.conditionals !== null) {
    const [calendars, events, labelCategories] = await Promise.all([
      dbService.getAll<CalendarCategory>('calendars'),
      dbService.getAll<CalendarEvent>('events'),
      dbService.getAll<MetaLabelCategory>('labelCategories'),
    ]);
    updates.conditionals = validateAndNormalizeTaskConditionals(
      updates.conditionals,
      calendars,
      events,
      labelCategories
    );
  }

  const normalizedUpdates = { ...updates };
  if (normalizedUpdates.parentTaskId === '') {
    normalizedUpdates.parentTaskId = null;
  }

  const updatedTask: Task = { ...task, ...normalizedUpdates };
  for (const key of Object.keys(normalizedUpdates) as (keyof Task)[]) {
    if (normalizedUpdates[key] === undefined) {
      delete (updatedTask as any)[key];
    }
  }

  await dbService.put('tasks', updatedTask);

  if (normalizedUpdates.completed === true) {
    await markDescendantsCompleted(id, updatedTask.completedAt || new Date().toISOString());
  }

  return updatedTask;
}

async function markDescendantsCompleted(parentTaskId: string, completedAt: string): Promise<void> {
  const allTasks = await dbService.getAll<Task>('tasks');
  const descendantIds = new Set<string>([parentTaskId]);
  let added = true;
  while (added) {
    added = false;
    for (const t of allTasks) {
      if (t.parentTaskId && descendantIds.has(t.parentTaskId) && !descendantIds.has(t.id)) {
        descendantIds.add(t.id);
        added = true;
      }
    }
  }

  descendantIds.delete(parentTaskId);
  for (const childId of descendantIds) {
    const child = allTasks.find(t => t.id === childId);
    if (child && !child.completed) {
      await dbService.put('tasks', {
        ...child,
        completed: true,
        completedAt,
      });
    }
  }
}

export async function toggleTask(
  id: string,
  completed: boolean
): Promise<Task | null> {
  const task = await dbService.get<Task>('tasks', id);
  if (!task) return null;

  const now = new Date().toISOString();
  const updated: Task = {
    ...task,
    completed,
    completedAt: completed ? now : undefined,
  };

  await dbService.put('tasks', updated);

  if (completed) {
    await markDescendantsCompleted(id, now);
  }

  return updated;
}

export async function toggleTaskStar(
  id: string,
  starred: boolean
): Promise<Task | null> {
  const task = await dbService.get<Task>('tasks', id);
  if (!task) return null;

  const updated: Task = { ...task, starred };
  await dbService.put('tasks', updated);
  return updated;
}

export async function deleteTask(id: string): Promise<boolean> {
  const task = await dbService.get<Task>('tasks', id);
  if (!task) return false;

  await dbService.deleteTaskAndSubtasks(id);
  return true;
}

export async function moveTasksToList(
  taskIds: string[],
  targetListId: string
): Promise<Task[]> {
  const moved: Task[] = [];
  for (const id of taskIds) {
    const task = await dbService.get<Task>('tasks', id);
    if (task) {
      const updated = { ...task, listId: targetListId };
      await dbService.put('tasks', updated);
      moved.push(updated);
    }
  }
  return moved;
}

export interface ProblemTaskReport {
  taskId: string;
  title: string;
  level: 'warning' | 'critical';
  type: TaskScheduleWarning['type'];
  reason: string;
  message: string;
  details?: string;
  dueDate?: string;
  dueTime?: string;
  estimatedTime?: string;
  parentTaskId?: string | null;
  conditionals?: any[];
}

export async function checkProblemTasks(filter?: 'all' | 'overdue' | 'impossible' | 'tight'): Promise<{
  totalProblems: number;
  criticalCount: number;
  warningCount: number;
  problems: ProblemTaskReport[];
  summary: string;
}> {
  const [tasks, events, calendars, labelCategories] = await Promise.all([
    dbService.getAll<Task>('tasks'),
    dbService.getAll<CalendarEvent>('events'),
    dbService.getAll<CalendarCategory>('calendars'),
    dbService.getAll<MetaLabelCategory>('labelCategories'),
  ]);

  let userPreferences: UserPreferences = DEFAULT_USER_PREFERENCES;
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('timeline_user_preferences');
      if (saved) userPreferences = JSON.parse(saved);
    } catch {}
  }

  const activeTasks = tasks.filter(t => !t.completed);
  const schedulingResult = calculateCombinatorialAllocations(
    activeTasks,
    events,
    7,
    22,
    userPreferences,
    calendars,
    labelCategories
  );

  const taskWarnings = schedulingResult.taskWarnings || {};
  let list: ProblemTaskReport[] = Object.values(taskWarnings).map(w => {
    const task = tasks.find(t => t.id === w.taskId);
    return {
      taskId: w.taskId,
      title: task?.title || 'Unknown task',
      level: w.level,
      type: w.type,
      reason: w.reason,
      message: w.message,
      details: w.details,
      dueDate: task?.dueDate,
      dueTime: task?.dueTime,
      estimatedTime: task?.estimatedTime,
      parentTaskId: task?.parentTaskId,
      conditionals: task?.conditionals,
    };
  });

  if (filter === 'overdue') {
    list = list.filter(p => p.type === 'overdue');
  } else if (filter === 'impossible') {
    list = list.filter(p => p.level === 'critical' || p.type === 'no_slot' || p.type === 'unallocated');
  } else if (filter === 'tight') {
    list = list.filter(p => p.type === 'tight_deadline');
  }

  const criticalCount = list.filter(p => p.level === 'critical').length;
  const warningCount = list.filter(p => p.level === 'warning').length;

  let summary = '';
  if (list.length === 0) {
    summary = 'No problematic tasks found. All active tasks have feasible scheduling slots and valid deadlines!';
  } else {
    summary = `Found ${list.length} problematic tasks (${criticalCount} critical, ${warningCount} warnings).`;
  }

  return {
    totalProblems: list.length,
    criticalCount,
    warningCount,
    problems: list,
    summary,
  };
}
