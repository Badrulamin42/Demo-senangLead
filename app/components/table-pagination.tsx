"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { DropdownSelect } from "./table-controls";

type TablePaginationProps = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  position?: "top" | "bottom";
  mobileInline?: boolean;
};

const limits = [10, 25, 50, 100];
const limitOptions = limits.map((item) => ({ value: String(item), label: `${item} per page` }));

function pageWindow(page: number, totalPages: number) {
  const start = Math.max(1, Math.min(page - 2, Math.max(totalPages - 4, 1)));
  return Array.from({ length: Math.min(totalPages, 5) }, (_, index) => start + index);
}

export function TablePagination({ page, limit, total, totalPages, onPageChange, onLimitChange, position = "bottom", mobileInline = false }: TablePaginationProps) {
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);
  const pages = pageWindow(page, totalPages);
  const borderClass = position === "top" ? "border-y border-base-300" : "border-t border-base-300";
  const mobileTopClass = position === "top" ? "sticky top-[10rem] z-10 -mx-3 mt-0 border-b border-base-300 bg-base-100/95 px-3 backdrop-blur md:static md:mx-0 md:mt-4 md:bg-transparent md:px-0" : "";
  const mobileInlineClass = mobileInline ? "mt-2 border-t border-base-300 px-0" : "";
  const activeBorderClass = mobileInline ? "" : borderClass;

  return (
    <div className={`relative z-30 mt-0 flex items-center justify-between gap-2 px-0 py-2 text-sm md:mt-2 md:py-3 ${activeBorderClass} ${mobileInline ? mobileInlineClass : mobileTopClass}`}>
      <div className="flex min-w-max shrink-0 items-center gap-2">
        <span className="rounded bg-base-200 px-2 py-1 text-[11px] font-semibold leading-none text-base-content md:bg-transparent md:px-0 md:py-0 md:text-xs md:font-medium md:text-base-content/60">
          {start}-{end} / {total}
        </span>
        <div className="w-[7.75rem] shrink-0 md:w-[8.25rem]">
          <DropdownSelect
            label="Rows"
            options={limitOptions}
            value={String(limit)}
            onChange={(nextValue) => onLimitChange(Number(nextValue))}
            compact
            placement={position === "top" && !mobileInline ? "top" : "bottom"}
          />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <div className="join">
          <button type="button" className="btn join-item btn-xs h-7 min-h-7 px-2 md:h-8 md:min-h-8" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
            <ChevronLeft size={14} />
          </button>
          {pages.map((item) => (
            <button
              key={item}
              type="button"
              className={`btn join-item btn-xs h-7 min-h-7 px-2 md:h-8 md:min-h-8 md:px-3 ${item === page ? "btn-primary" : "btn-ghost border border-base-300 bg-base-100"} ${item === page ? "" : "hidden sm:inline-flex"}`}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ))}
          <button type="button" className="btn join-item btn-xs h-7 min-h-7 px-2 md:h-8 md:min-h-8" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Next page">
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
