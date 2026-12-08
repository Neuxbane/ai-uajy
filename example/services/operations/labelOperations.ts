import { dbService } from '../../db/indexeddb';
import { MetaLabelCategory, MetaLabelCategoryType, MetaLabelValue, Task } from '../../types';
import { sortCategoriesHierarchically } from '../../utils/categoryHierarchy';

export async function getLabelCategories(): Promise<MetaLabelCategory[]> {
  const categories = await dbService.getAll<MetaLabelCategory>('labelCategories');
  // Auto-heal legacy or value-only categories:
  // If any category has values[] but does not have corresponding child MetaLabelCategory entries,
  // create child categories so they appear in "Subgroups & Sub-labels" and support multi-level nesting!
  for (const cat of categories) {
    if (cat.values && cat.values.length > 0) {
      const existingChildren = categories.filter(c => c.parentId === cat.id);
      for (const val of cat.values) {
        if (!existingChildren.some(c => c.name.toLowerCase() === val.name.toLowerCase())) {
          const childCat: MetaLabelCategory = {
            id: val.id || `cat-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            name: val.name,
            color: val.color || cat.color || '#039be5',
            type: cat.type || 'label',
            unit: cat.unit,
            parentId: cat.id,
            order: existingChildren.length + (val.order ?? 0),
          };
          categories.push(childCat);
          await dbService.put('labelCategories', childCat);
        }
      }
    }
  }
  return sortCategoriesHierarchically(categories);
}

export async function createLabelCategory(
  name: string,
  color: string = '#039be5',
  type: MetaLabelCategoryType = 'label',
  unit?: string,
  parentId?: string | null,
  initialValues?: (string | Partial<MetaLabelValue>)[]
): Promise<MetaLabelCategory> {
  const existing = await getLabelCategories();

  // Resolve parentId if given as category name or id
  let resolvedParentId: string | null = null;
  if (parentId) {
    const matchedParent = existing.find(c => 
      c.id === parentId || 
      c.name.toLowerCase().trim() === parentId.toLowerCase().trim()
    );
    resolvedParentId = matchedParent ? matchedParent.id : parentId;
  }

  const DEFAULT_COLORS = ['#34a853', '#fbbc04', '#ea4335', '#4285f4', '#9c27b0', '#00bcd4', '#009688', '#ff7043'];
  const newCatId = `cat-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
  const parsedValues: MetaLabelValue[] = [];
  const childCategoriesToCreate: MetaLabelCategory[] = [];

  if (initialValues && Array.isArray(initialValues)) {
    initialValues.forEach((v, idx) => {
      let valName = '';
      let valColor = DEFAULT_COLORS[idx % DEFAULT_COLORS.length] || color;
      let valNum: number | undefined = undefined;
      const valType: MetaLabelCategoryType = type || 'label';
      const valUnit: string | undefined = unit;

      if (typeof v === 'string') {
        valName = v.trim();
      } else if (v && typeof v === 'object') {
        valName = (v.name || '').trim();
        if (v.color) valColor = v.color;
        if (v.numericValue !== undefined) valNum = v.numericValue;
      }

      if (valName) {
        const valId = (typeof v === 'object' && v.id) ? v.id : `cat-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`;
        parsedValues.push({
          id: valId,
          name: valName,
          color: valColor,
          order: idx,
          numericValue: valNum,
        });

        // Create generic child MetaLabelCategory for full multi-nested support
        childCategoriesToCreate.push({
          id: valId,
          name: valName,
          color: valColor,
          type: valType,
          unit: valUnit,
          parentId: newCatId,
          order: idx,
        });
      }
    });
  }

  const newCat: MetaLabelCategory = {
    id: newCatId,
    name: name.trim() || 'Untitled Category',
    color,
    type,
    unit: unit?.trim() || undefined,
    parentId: resolvedParentId,
    values: parsedValues,
    order: existing.length,
  };

  const allToSave = [...existing, newCat, ...childCategoriesToCreate];
  const updatedList = sortCategoriesHierarchically(allToSave);
  for (const cat of updatedList) {
    await dbService.put('labelCategories', cat);
  }
  return newCat;
}

export async function updateLabelCategory(
  categoryId: string,
  updates: Partial<MetaLabelCategory>
): Promise<MetaLabelCategory | null> {
  const existing = await getLabelCategories();
  const target = existing.find(c => c.id === categoryId);
  if (!target) return null;

  const updatedCat: MetaLabelCategory = {
    ...target,
    ...updates,
  };

  const updatedList = sortCategoriesHierarchically(
    existing.map(c => c.id === categoryId ? updatedCat : c)
  );

  for (const c of updatedList) {
    await dbService.put('labelCategories', c);
  }
  return updatedCat;
}

export async function deleteLabelCategory(categoryId: string): Promise<boolean> {
  const existing = await getLabelCategories();
  const target = existing.find(c => c.id === categoryId);
  if (!target) return false;

  await dbService.delete('labelCategories', categoryId);

  // Unparent any direct orphaned children
  const remaining = existing.filter(c => c.id !== categoryId);
  for (const c of remaining) {
    if (c.parentId === categoryId) {
      await dbService.put('labelCategories', { ...c, parentId: null });
    }
  }

  // Remove references to this label category in all tasks
  const tasks = await dbService.getAll<Task>('tasks');
  for (const task of tasks) {
    if (task.labels && task.labels[categoryId]) {
      const updatedLabels = { ...task.labels };
      delete updatedLabels[categoryId];
      await dbService.put('tasks', { ...task, labels: updatedLabels });
    }
  }

  return true;
}

export async function addSubcategory(
  parentCategoryNameOrId: string,
  name: string,
  color?: string,
  type: MetaLabelCategoryType = 'label',
  unit?: string,
  sublabels?: (string | Partial<MetaLabelValue>)[]
): Promise<MetaLabelCategory | null> {
  const existing = await getLabelCategories();
  const parent = existing.find(c =>
    c.id === parentCategoryNameOrId ||
    c.name.toLowerCase().trim() === parentCategoryNameOrId.toLowerCase().trim()
  );

  if (!parent) return null;

  return await createLabelCategory(
    name,
    color || parent.color || '#039be5',
    type,
    unit || parent.unit,
    parent.id,
    sublabels
  );
}

export const addSublabel = addSubcategory;

export async function addValueToCategory(
  categoryId: string,
  valueName: string,
  color?: string,
  numericValue?: number
): Promise<MetaLabelValue | null> {
  const existing = await getLabelCategories();
  const cat = existing.find(c => 
    c.id === categoryId || 
    c.name.toLowerCase().trim() === categoryId.toLowerCase().trim()
  );
  if (!cat) return null;

  const childId = `cat-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
  const childColor = color || cat.color || '#039be5';
  const newValue: MetaLabelValue = {
    id: childId,
    name: valueName.trim(),
    color: childColor,
    order: cat.values?.length || 0,
    numericValue: numericValue !== undefined && !isNaN(numericValue) ? numericValue : undefined,
  };

  const updatedCat: MetaLabelCategory = {
    ...cat,
    values: [...(cat.values || []), newValue],
  };

  // Also create generic child MetaLabelCategory so it shows under Subgroups & Sub-labels and supports further nesting
  const existingChildren = existing.filter(c => c.parentId === cat.id);
  const childCat: MetaLabelCategory = {
    id: childId,
    name: valueName.trim(),
    color: childColor,
    type: cat.type || 'label',
    unit: cat.unit,
    parentId: cat.id,
    order: existingChildren.length,
  };

  await dbService.put('labelCategories', updatedCat);
  await dbService.put('labelCategories', childCat);
  return newValue;
}

export async function deleteValueFromCategory(
  categoryId: string,
  valueId: string
): Promise<boolean> {
  const existing = await getLabelCategories();
  const cat = existing.find(c => c.id === categoryId);
  if (!cat) return false;

  const updatedCat: MetaLabelCategory = {
    ...cat,
    values: (cat.values || []).filter(v => v.id !== valueId),
  };

  await dbService.put('labelCategories', updatedCat);

  // Remove this specific value from all tasks
  const tasks = await dbService.getAll<Task>('tasks');
  for (const task of tasks) {
    if (task.labels && task.labels[categoryId] === valueId) {
      const updatedLabels = { ...task.labels };
      delete updatedLabels[categoryId];
      await dbService.put('tasks', { ...task, labels: updatedLabels });
    }
  }

  return true;
}

export async function reorderCategories(
  categories: MetaLabelCategory[]
): Promise<MetaLabelCategory[]> {
  const updated = sortCategoriesHierarchically(categories);
  for (const cat of updated) {
    await dbService.put('labelCategories', cat);
  }
  return updated;
}

export async function reorderValues(
  categoryId: string,
  values: MetaLabelValue[]
): Promise<MetaLabelCategory | null> {
  const existing = await getLabelCategories();
  const cat = existing.find(c => c.id === categoryId);
  if (!cat) return null;

  const updatedValues = values.map((v, index) => ({ ...v, order: index }));
  const updatedCat = { ...cat, values: updatedValues };
  await dbService.put('labelCategories', updatedCat);
  return updatedCat;
}
