import type { TableColumn, PendingInsertion } from "../types/editor";

/**
 * Generates a unique temporary ID for a pending insertion
 */
export function generateTempId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

/**
 * Initializes the data of a new row with default values
 */
export function initializeNewRow(
  columns: TableColumn[],
): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  columns.forEach((col) => {
    if (col.is_auto_increment) {
      data[col.name] = null; // Auto-increment handled by the DB
    } else if (col.is_nullable) {
      data[col.name] = null; // NULL by default
    } else {
      data[col.name] = ""; // Empty string for required fields
    }
  });

  return data;
}

/**
 * Validates a pending insertion by checking mandatory fields
 * @returns Column → error message map (empty if validation passes)
 */
export function validatePendingInsertion(
  insertion: PendingInsertion,
  columns: TableColumn[],
): Record<string, string> {
  const errors: Record<string, string> = {};

  columns.forEach((col) => {
    // Skip auto-increment columns (they're optional - can be provided or auto-generated)
    if (col.is_auto_increment) {
      return;
    }

    if (col.default_value) {
      return;
    }

    // Check required fields
    if (!col.is_nullable) {
      const value = insertion.data[col.name];
      if (value === null || value === undefined || value === "") {
        errors[col.name] = "Required field";
      }
    }
  });

  return errors;
}

/**
 * Converts a pending insertion into format for backend insert_record
 */
export function insertionToBackendData(
  insertion: PendingInsertion,
  columns: TableColumn[],
): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  columns.forEach((col) => {
    const value = insertion.data[col.name];

    // Skip auto-increment columns if no value provided (let DB generate it)
    if (
      col.is_auto_increment &&
      (value === null || value === undefined || value === "")
    ) {
      return;
    }

    // Skip columns with default value if no value provided (let DB use default)
    if (
      col.default_value &&
      (value === null || value === undefined || value === "")
    ) {
      return;
    }

    data[col.name] = value;
  });

  return data;
}

/**
 * Filters pending insertions by row selection
 */
export function filterInsertionsBySelection(
  pendingInsertions: Record<string, PendingInsertion>,
  selectedDisplayIndices: Set<number>,
): PendingInsertion[] {
  return Object.values(pendingInsertions).filter((insertion) =>
    selectedDisplayIndices.has(insertion.displayIndex),
  );
}

export type InsertPosition =
  | { kind: "top" }
  | { kind: "bottom" }
  | { kind: "above"; displayIndex: number }
  | { kind: "below"; displayIndex: number };

/**
 * Returns the sort keys (insertion `displayIndex` values) of all entries that
 * would appear in the merged grid, indexed by their final display position.
 * Existing rows contribute their natural index (0..n-1); insertions contribute
 * their stored `displayIndex`. The result is sorted ascending and used to
 * pick a fractional sort key when adding a new insertion.
 */
function collectMergedSortKeys(
  existingRowCount: number,
  pendingInsertions: Record<string, PendingInsertion> | undefined,
): number[] {
  const keys: number[] = [];
  for (let i = 0; i < existingRowCount; i += 1) {
    keys.push(i);
  }
  if (pendingInsertions) {
    Object.values(pendingInsertions).forEach((ins) => {
      keys.push(ins.displayIndex);
    });
  }
  return keys.sort((a, b) => a - b);
}

/**
 * Computes a sort key for a new insertion at the given logical position.
 *
 * The resulting key is fractional and chosen so the new row lands at the
 * requested merged-grid position once the grid is sorted by sort key.
 *
 * For `above` / `below` with a `displayIndex` from the rendered grid, we
 * splice between the neighbors at that position to keep ordering stable when
 * multiple inserts target the same anchor.
 */
export function computeInsertionSortKey(
  position: InsertPosition,
  existingRowCount: number,
  pendingInsertions: Record<string, PendingInsertion> | undefined,
): number {
  const sortedKeys = collectMergedSortKeys(existingRowCount, pendingInsertions);

  if (sortedKeys.length === 0) {
    return 0;
  }

  const first = sortedKeys[0];
  const last = sortedKeys[sortedKeys.length - 1];

  if (position.kind === "top") {
    return first - 1;
  }
  if (position.kind === "bottom") {
    return last + 1;
  }

  const targetIdx = position.displayIndex;
  if (targetIdx < 0 || targetIdx >= sortedKeys.length) {
    return position.kind === "above" ? first - 1 : last + 1;
  }

  if (position.kind === "above") {
    const anchor = sortedKeys[targetIdx];
    if (targetIdx === 0) return anchor - 1;
    const prev = sortedKeys[targetIdx - 1];
    return (prev + anchor) / 2;
  }

  const anchor = sortedKeys[targetIdx];
  if (targetIdx === sortedKeys.length - 1) return anchor + 1;
  const next = sortedKeys[targetIdx + 1];
  return (anchor + next) / 2;
}

/**
 * Returns the final on-screen display index for the row that has the given
 * sort key, mirroring DataGrid's sorted merge. Used when callers (e.g. the
 * toolbar selection or auto-scroll) need to know where a new insertion will
 * end up.
 */
export function findDisplayIndexForSortKey(
  sortKey: number,
  existingRowCount: number,
  pendingInsertions: Record<string, PendingInsertion> | undefined,
  newTempId?: string,
): number {
  const entries: Array<{ sortKey: number; tempId?: string; existingIdx?: number }> = [];
  for (let i = 0; i < existingRowCount; i += 1) {
    entries.push({ sortKey: i, existingIdx: i });
  }
  if (pendingInsertions) {
    Object.entries(pendingInsertions).forEach(([tempId, ins]) => {
      entries.push({ sortKey: ins.displayIndex, tempId });
    });
  }
  if (newTempId !== undefined) {
    entries.push({ sortKey, tempId: newTempId });
  }
  entries.sort((a, b) => a.sortKey - b.sortKey);
  const idx = entries.findIndex(
    (e) => e.sortKey === sortKey && e.tempId === newTempId,
  );
  return idx >= 0 ? idx : 0;
}
