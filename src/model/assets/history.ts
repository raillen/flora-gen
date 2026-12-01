export interface RecipeHistory<T> {
  push(snapshot: T): void;
  undo(): T | undefined;
  redo(): T | undefined;
  canUndo(): boolean;
  canRedo(): boolean;
  current(): T;
  reset(snapshot: T): void;
}

/**
 * Immutable JSON-cloned undo/redo history stack for procedural recipes.
 * Deduplicates consecutive identical states to keep Undo responsive.
 */
export function createRecipeHistory<T>(initial: T, maxEntries = 60): RecipeHistory<T> {
  let stack: string[] = [JSON.stringify(initial)];
  let index = 0;

  function clone(serialized: string): T {
    return JSON.parse(serialized) as T;
  }

  return {
    push(snapshot: T): void {
      const serialized = JSON.stringify(snapshot);
      if (stack[index] === serialized) return;
      stack = stack.slice(0, index + 1);
      stack.push(serialized);
      if (stack.length > maxEntries) {
        stack.shift();
      }
      index = stack.length - 1;
    },
    undo(): T | undefined {
      if (index <= 0) return undefined;
      index -= 1;
      return clone(stack[index]!);
    },
    redo(): T | undefined {
      if (index >= stack.length - 1) return undefined;
      index += 1;
      return clone(stack[index]!);
    },
    canUndo(): boolean {
      return index > 0;
    },
    canRedo(): boolean {
      return index < stack.length - 1;
    },
    current(): T {
      return clone(stack[index]!);
    },
    reset(snapshot: T): void {
      stack = [JSON.stringify(snapshot)];
      index = 0;
    },
  };
}

export interface ParameterLockStore {
  isLocked(key: string): boolean;
  toggle(key: string): boolean;
  setLocked(key: string, locked: boolean): void;
  isGroupLocked(keys: readonly string[]): boolean;
  toggleGroup(keys: readonly string[]): boolean;
  clear(): void;
}

export function createParameterLockStore(): ParameterLockStore {
  const lockedKeys = new Set<string>();

  return {
    isLocked(key: string): boolean {
      return lockedKeys.has(key);
    },
    toggle(key: string): boolean {
      if (lockedKeys.has(key)) {
        lockedKeys.delete(key);
        return false;
      }
      lockedKeys.add(key);
      return true;
    },
    setLocked(key: string, locked: boolean): void {
      if (locked) lockedKeys.add(key);
      else lockedKeys.delete(key);
    },
    isGroupLocked(keys: readonly string[]): boolean {
      return keys.length > 0 && keys.every(key => lockedKeys.has(key));
    },
    toggleGroup(keys: readonly string[]): boolean {
      const next = !keys.every(key => lockedKeys.has(key));
      for (const key of keys) {
        if (next) lockedKeys.add(key);
        else lockedKeys.delete(key);
      }
      return next;
    },
    clear(): void {
      lockedKeys.clear();
    },
  };
}
