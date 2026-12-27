type Fields = Record<string, unknown>;
type Item = Fields & { id: string };

const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isItems = (value: unknown): value is Item[] =>
  Array.isArray(value) &&
  value.every(item => isRecord(item) && typeof item.id === 'string');

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Writes only the fields that are different. A column or a view that is written
 * as a whole would throw away what another device changed in it.
 */
export function changeFields<T extends object>(target: T, changes: Partial<T>) {
  for (const key of Object.keys(changes) as (keyof T)[]) {
    const value = changes[key];
    if (!same(target[key], value)) target[key] = value as T[keyof T];
  }
}

/** The settings of a column: also the options of a select are merged by id. */
export function changeData(target: Fields, next: Fields) {
  for (const key of Object.keys(target)) {
    if (!(key in next)) delete target[key];
  }
  for (const [key, value] of Object.entries(next)) {
    const old = target[key];
    if (isItems(old) && isItems(value) && changeItems(old, value)) continue;
    changeFields(target, { [key]: value });
  }
}

/** False when the items are in a new order: then the list is written whole. */
function changeItems(list: Item[], next: Item[]) {
  const ids = next.map(item => item.id);
  const kept = list.map(item => item.id).filter(id => ids.includes(id));
  const order = ids.filter(id => kept.includes(id));
  if (new Set(ids).size !== ids.length || !same(kept, order)) return false;

  for (const item of list.filter(item => !ids.includes(item.id))) {
    list.splice(list.indexOf(item), 1);
  }
  next.forEach((item, index) => {
    const old = list[index];
    if (old?.id === item.id) changeFields(old, item);
    else list.splice(index, 0, item);
  });
  return true;
}
