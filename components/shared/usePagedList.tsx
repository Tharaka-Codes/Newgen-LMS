"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { ActionButton } from "./ActionButton";

export function usePagedList<T>(endpoint: string, key: string, noun: string, facet: string, options: string[]) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useQuery({
    queryKey: [endpoint, term, filter, page],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ q: term, filter, page: String(page) });
      const res = await fetch(`/api/v1/${endpoint}?${params}`, { signal });
      if (!res.ok) throw new Error("Unable to load records.");
      const { data } = await res.json();
      return { items: data[key] as T[], more: Boolean(data.more) };
    },
  });
  const controls = <>
    <div className="flex flex-wrap gap-2">
      <Input className="h-12 rounded-full bg-card px-4 sm:max-w-sm md:text-base" type="search"
        placeholder={`Search ${noun}`} aria-label={`Search ${noun}`} maxLength={120} value={search}
        onChange={event => { setPage(0); setSearch(event.target.value); }} />
      <NativeSelect aria-label={`Filter ${noun} by ${facet}`} className="[&_select]:h-12 [&_select]:bg-card [&_select]:border-input [&_select]:text-base"
        value={filter} onChange={event => { setPage(0); setFilter(event.target.value); }}>
        <option value="">All {facet}</option>
        {options.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
      </NativeSelect>
      {(search || filter) && <ActionButton onClick={() => { setPage(0); setFilter(""); setSearch(""); setTerm(""); }}>Clear filters</ActionButton>}
      {page > 0 && <ActionButton onClick={() => setPage(page - 1)}>Newer</ActionButton>}
      {query.data?.more && <ActionButton onClick={() => setPage(page + 1)}>Older</ActionButton>}
    </div>
    {query.isError && <p role="alert">Could not load {noun}. <button onClick={() => query.refetch()}>Try again</button></p>}
    {query.data?.items.length === 0 && <p role="status">{filter || term ? "No matches. Try another search." : `No ${noun} yet.`}</p>}
  </>;
  return { data: query.data?.items, controls, isLoading: query.isLoading };
}
