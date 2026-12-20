const collator = new Intl.Collator("en-IN", { numeric: true, sensitivity: "base" });

export function nextSort(current, field) {
  if (current?.field !== field) return { field, direction: "asc" };
  if (current.direction === "asc") return { field, direction: "desc" };
  return undefined;
}

export function sortFields(columns) {
  return columns.flatMap((column) => (column?.field ? [column.field] : []));
}

function missing(value) {
  return value == null || value === "" || Number.isNaN(value);
}

// Only call this on a complete result set. A fixed ID tie-breaker keeps equal
// values on the same pages regardless of the source array's order.
export function sortRows(rows, columns, sort) {
  if (!sort || !["asc", "desc"].includes(sort.direction)) return rows;
  const column = columns.find((item) => item?.field && item.field === sort.field);
  if (!column) return rows;
  const read = column.value ?? ((row) => row[column.field]);
  const direction = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = read(a);
    const right = read(b);
    // Keep missing entries at the end for either direction.
    if (missing(left) !== missing(right)) return missing(left) ? 1 : -1;
    if (!missing(left)) {
      const difference =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : collator.compare(left, right);
      if (difference) return direction * difference;
    }
    return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
  });
}
