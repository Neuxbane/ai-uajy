import { dbService } from '../../db/indexeddb';
import { TaskList, Task } from '../../types';

export async function getLists(): Promise<TaskList[]> {
  const lists = await dbService.getAll<TaskList>('lists');
  return lists.sort((a, b) => a.order - b.order);
}

export async function createList(
  name: string,
  color: string = '#039be5'
): Promise<TaskList> {
  const lists = await getLists();
  const newList: TaskList = {
    id: `list-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    name: name.trim() || 'New List',
    color,
    order: lists.length,
  };

  await dbService.put('lists', newList);
  return newList;
}

export async function updateList(
  id: string,
  updates: Partial<TaskList>
): Promise<TaskList | null> {
  const list = await dbService.get<TaskList>('lists', id);
  if (!list) return null;

  const updated: TaskList = { ...list, ...updates };
  await dbService.put('lists', updated);
  return updated;
}

export async function deleteList(
  id: string
): Promise<{ success: boolean; deletedTasksCount: number }> {
  const list = await dbService.get<TaskList>('lists', id);
  if (!list || list.isDefault) {
    return { success: false, deletedTasksCount: 0 };
  }

  await dbService.delete('lists', id);

  // Cascading deletion of tasks belonging to this list
  const allTasks = await dbService.getAll<Task>('tasks');
  const tasksToDelete = allTasks.filter(t => t.listId === id);
  for (const t of tasksToDelete) {
    await dbService.deleteTaskAndSubtasks(t.id);
  }

  return { success: true, deletedTasksCount: tasksToDelete.length };
}
