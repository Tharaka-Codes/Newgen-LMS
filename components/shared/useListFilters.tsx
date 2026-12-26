"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { ActionButton } from "./ActionButton";

type Field<T> = (row: T) => string | string[];

function values(value: string | string[]) {
  return Array.isArray(value) ? value : [value];
}

function label(value: string) {
  return value.replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
}

/** Keep the full authorized dataset intact, including unsaved roster entries. */
export function useListFilters<T>(
  data: readonly T[] | undefined,
  noun: string,
  text: (row: T) => string,
  filters: Record<string, Field<T>>,
) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const fields = Object.entries(filters);
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const active = terms.length > 0 || Object.values(selected).some(Boolean);
  const rows = data ?? [];
  const items = active ? rows.filter(row => {
    if (!fields.every(([name, field]) => !selected[name] || values(field(row)).includes(selected[name]))) return false;
    const haystack = [text(row), ...fields.flatMap(([, field]) => values(field(row)))].join(" ").toLowerCase();
    return terms.every(term => haystack.includes(term));
  }) : rows;

  const controls = (rows.length > 0 || active) && (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" aria-label={`Search ${noun}`} placeholder={`Search ${noun}`}
          className="h-12 w-full min-w-0 rounded-full bg-card px-4 text-base sm:max-w-sm sm:flex-1 sm:basis-56 md:text-base"
          value={search} onChange={e => setSearch(e.target.value)} />
        {fields.map(([name, field]) => {
          const options = new Set(rows.flatMap(row => values(field(row))).filter(Boolean));
          if (selected[name]) options.add(selected[name]);
          return <NativeSelect key={name} aria-label={`Filter ${noun} by ${name}`}
            className="min-w-0 max-w-full flex-1 basis-32 sm:max-w-56 [&_select]:h-12 [&_select]:border-input [&_select]:bg-card [&_select]:text-base"
            value={selected[name] ?? ""}
            onChange={e => setSelected({ ...selected, [name]: e.target.value })}>
            <option value="">All {name}</option>
            {[...options].sort((a,b) => a.localeCompare(b, "en", { numeric: true })).map(option =>
              <option key={option} value={option}>{label(option)}</option>)}
          </NativeSelect>;
        })}
        {active && <ActionButton type="button" onClick={() => { setSearch(""); setSelected({}); }}>Clear filters</ActionButton>}
      </div>
      {active && <p role="status" className="text-base text-muted-foreground">
        {items.length ? `Showing ${items.length} of ${rows.length}` : "No matches. Try another search or clear filters."}
      </p>}
    </div>
  );
  return { items, controls, active };
}
