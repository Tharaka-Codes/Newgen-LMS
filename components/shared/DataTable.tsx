"use client";

import * as React from "react";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  loading?: boolean;
  emptyMessage?: string;
  pageCount?: number;
  currentPage?: number;
  onPageChange?: (page: number) => void;
  mobileStacked?: boolean;
  mobileCardRender?: (row: TData) => React.ReactNode;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  loading = false,
  emptyMessage = "No records found.",
  pageCount = 1,
  currentPage = 1,
  onPageChange,
  mobileCardRender,
  mobileStacked = false,
}: DataTableProps<TData, TValue>) {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount,
  });

  const showMobileCards = !!mobileCardRender || mobileStacked;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-3xl" />
        <Skeleton className="h-16 w-full rounded-3xl" />
        <Skeleton className="h-16 w-full rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Desktop & Tablet Table View */}
      <div className={showMobileCards ? "hidden md:block" : "block"}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-32 text-center text-muted-foreground"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {showMobileCards && (
        <div className="grid gap-2.5 md:hidden">
          {table.getRowModel().rows.length ? table.getRowModel().rows.map((row) => (
            <div key={row.id} className="min-w-0 rounded-xl border bg-background p-3.5">
              {mobileCardRender ? mobileCardRender(row.original) : (
                <dl className="space-y-2.5">
                  {row.getVisibleCells().map((cell) => {
                    const heading = cell.column.columnDef.header;
                    return (
                      <div key={cell.id} className="min-w-0 text-sm break-words">
                        {typeof heading === "string" && heading && <dt className="mb-0.5 text-xs text-muted-foreground">{heading}</dt>}
                        <dd className="min-w-0">{flexRender(cell.column.columnDef.cell, cell.getContext())}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </div>
          )) : (
            <p className="rounded-xl border border-dashed bg-card p-4 text-sm text-muted-foreground">{emptyMessage}</p>
          )}
        </div>
      )}

      {/* Pagination Controls */}
      {pageCount > 1 && onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2">
          <p className="text-sm text-muted-foreground font-medium">
            Page <span className="text-foreground">{currentPage}</span> of{" "}
            <span className="text-foreground">{pageCount}</span>
          </p>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
              disabled={currentPage <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => onPageChange(Math.min(pageCount, currentPage + 1))}
              disabled={currentPage >= pageCount}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
