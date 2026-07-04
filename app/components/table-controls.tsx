"use client";

import { Check, ChevronDown, SlidersHorizontal, ListFilter, Search, X, type LucideIcon } from "lucide-react";
import { Children, isValidElement, useState, type ReactElement, type ReactNode } from "react";
import { TablePagination } from "./table-pagination";

type TableToolbarProps = {
  children: ReactNode;
  align?: "between" | "start";
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onLimitChange: (limit: number) => void;
  };
};

type SearchControlProps = {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  className?: string;
};

type FilterSelectProps<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  label: string;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  clearValue?: T;
};

type DropdownSelectOption<T extends string> = {
  value: T;
  label: ReactNode;
};

type DropdownSelectProps<T extends string> = {
  label: string;
  options: DropdownSelectOption<T>[];
  value: T | T[];
  onChange: (value: T | T[]) => void;
  multiple?: boolean;
  icon?: LucideIcon;
  className?: string;
  buttonClassName?: string;
  compact?: boolean;
  placement?: "top" | "bottom";
  clearValue?: T | T[];
  disabled?: boolean;
};

type ResponsiveSelectProps<T extends string> = {
  label: string;
  options: DropdownSelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  icon?: LucideIcon;
  className?: string;
  buttonClassName?: string;
};

type OptionElement = ReactElement<{ value?: string | number; children?: ReactNode }>;

function isOptionElement(value: ReactNode): value is OptionElement {
  return isValidElement<{ value?: string | number; children?: ReactNode }>(value);
}

export function DropdownSelect<T extends string>({
  label,
  options,
  value,
  onChange,
  multiple = false,
  icon: Icon = ListFilter,
  className = "",
  buttonClassName = "",
  compact = false,
  placement = "bottom",
  clearValue,
  disabled = false
}: DropdownSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const values = Array.isArray(value) ? value : [value];
  const clearValues = clearValue === undefined ? [] : Array.isArray(clearValue) ? clearValue : [clearValue];
  const hasActiveValue = clearValue !== undefined && (Array.isArray(value) ? value.length !== clearValues.length || value.some((item) => !clearValues.includes(item)) : value !== clearValue);
  const selectedLabels = options.filter((option) => values.includes(option.value)).map((option) => option.label);
  const buttonLabel = selectedLabels.length ? selectedLabels.map((item) => typeof item === "string" || typeof item === "number" ? item : "").filter(Boolean).join(", ") : label;

  function choose(nextValue: T) {
    if (multiple) {
      const nextValues = values.includes(nextValue) ? values.filter((item) => item !== nextValue) : [...values, nextValue];
      onChange(nextValues as T[]);
      return;
    }
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <div className={`dropdown w-full ${placement === "top" ? "dropdown-top" : ""} ${open ? "dropdown-open relative z-[260]" : "relative z-0"} ${className}`}>
      <div className="join w-full">
        <button type="button" className={`btn join-item min-w-0 flex-1 justify-start border border-base-300 bg-base-100 font-medium shadow-sm ${compact ? "h-7 min-h-7 gap-1.5 px-2" : "h-10 min-h-10 gap-2 px-3"} ${buttonClassName}`} onClick={() => setOpen((current) => !current)} disabled={disabled} aria-expanded={open}>
          {compact ? null : <Icon size={16} className="text-base-content/45" />}
          <span className={`min-w-0 flex-1 text-left ${compact ? "whitespace-nowrap text-xs" : "truncate text-sm"}`}>{buttonLabel || label}</span>
          <ChevronDown size={compact ? 13 : 16} className={`shrink-0 text-base-content/45 transition ${open ? "rotate-180" : ""}`} />
        </button>
        {hasActiveValue ? (
          <button
            type="button"
            className={`btn join-item border border-base-300 bg-base-100 px-2 text-base-content/55 hover:text-error ${compact ? "h-7 min-h-7" : "h-10 min-h-10"}`}
            onClick={() => onChange(clearValue as T | T[])}
            disabled={disabled}
            aria-label={`Clear ${label}`}
            title={`Clear ${label}`}
          >
            <X size={compact ? 13 : 16} />
          </button>
        ) : null}
      </div>
      {open ? (
        <>
          <div className="fixed inset-0 z-[250]" onClick={() => setOpen(false)} />
          <div className={`dropdown-content z-[270] max-h-72 w-max min-w-full overflow-y-auto rounded-box border border-base-300 bg-base-100 p-1 shadow-xl ${placement === "top" ? "mb-2" : "mt-2"}`}>
            {options.map((option) => {
              const selected = values.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  data-filter-option
                  className={`flex min-h-10 w-full items-center gap-2 rounded-box px-3 text-left text-sm hover:bg-base-200 ${selected ? "bg-primary/10 text-primary" : ""}`}
                  onClick={() => choose(option.value)}
                >
                  <span className={`grid size-5 place-items-center rounded border ${selected ? "border-primary bg-primary text-primary-content" : "border-base-300"}`}>
                    {selected ? <Check size={13} /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ResponsiveSelect<T extends string>({ label, options, value, onChange, icon, className = "", buttonClassName = "" }: ResponsiveSelectProps<T>) {
  return (
    <div className={`min-w-0 ${className}`}>
      <DropdownSelect
        label={label}
        icon={icon}
        options={options}
        value={value}
        onChange={(nextValue) => onChange(nextValue as T)}
        buttonClassName={buttonClassName}
        compact
      />
    </div>
  );
}

export function TableToolbar({ children, align = "start", pagination }: TableToolbarProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const items = Children.toArray(children);
  const search = items[0] ?? null;
  const filters = items.slice(1);

  return (
    <>
      <div className="sticky top-0 z-[120] -mx-3 mt-2 border-y border-base-300 bg-base-100/95 px-3 shadow-sm backdrop-blur md:hidden">
        <div className="py-2">
        <div className="grid grid-cols-[minmax(0,1fr)_3rem] gap-2">
          <div className="min-w-0">{search}</div>
          {filters.length ? (
            <button type="button" className="btn btn-square btn-primary" aria-label="Open filters" onClick={() => setFilterOpen(true)}>
              <SlidersHorizontal size={18} />
            </button>
          ) : null}
        </div>
        </div>
        {pagination ? <TablePagination {...pagination} position="top" mobileInline /> : null}
      </div>

      <div className={`mt-4 hidden flex-wrap items-center gap-3 md:flex ${align === "between" ? "justify-between" : ""}`}>
        {children}
      </div>

      {filterOpen ? (
        <dialog className="modal modal-open md:hidden">
          <div className="modal-box max-h-[80vh] max-w-sm overflow-visible p-0">
            <div className="flex items-center justify-between border-b border-base-300 p-4">
              <h3 className="text-base font-semibold">Filters</h3>
              <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={() => setFilterOpen(false)} aria-label="Close filters">
                <X size={18} />
              </button>
            </div>
            <div className="grid gap-3 overflow-visible p-4">
              {filters.length ? filters : <p className="text-sm text-base-content/60">No filters available.</p>}
            </div>
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={() => setFilterOpen(false)}>close</button>
          </form>
        </dialog>
      ) : null}
    </>
  );
}

export function SearchControl({ value, placeholder, onChange, className = "sm:max-w-xs" }: SearchControlProps) {
  return (
    <div className={`relative w-full ${className}`}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40" />
      <input
        className="input input-bordered h-10 w-full bg-base-100 pl-10 pr-10 text-sm shadow-sm transition focus:outline-none focus:ring-2 focus:ring-primary/20 md:h-10"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          type="button"
          className="btn btn-circle btn-ghost btn-xs absolute right-2 top-1/2 -translate-y-1/2 text-base-content/55 hover:text-error"
          onClick={() => onChange("")}
          aria-label="Clear search"
          title="Clear search"
        >
          <X size={15} />
        </button>
      ) : null}
    </div>
  );
}

export function FilterSelect<T extends string>({ value, onChange, label, icon: Icon = ListFilter, children, className = "", clearValue }: FilterSelectProps<T>) {
  const options = Children.toArray(children)
    .filter(isOptionElement)
    .map((option) => ({
      value: String(option.props.value ?? "") as T,
      label: option.props.children
    }));
  const resolvedClearValue = clearValue ?? options[0]?.value;
  const hasActiveValue = resolvedClearValue !== undefined && value !== resolvedClearValue;

  return (
    <div className={`w-full min-w-36 md:w-auto ${className}`}>
      <div className="md:hidden">
        <DropdownSelect label={label} icon={Icon} options={options} value={value} onChange={(nextValue) => onChange(nextValue as T)} clearValue={resolvedClearValue} />
      </div>
      <div className="relative hidden items-center md:inline-flex md:w-full">
        <Icon size={16} className="pointer-events-none absolute left-3 text-base-content/45" />
        <select
          className="select select-bordered h-10 min-h-10 w-full bg-base-100 pl-9 pr-12 text-sm font-medium shadow-sm"
          value={value}
          onChange={(event) => onChange(event.target.value as T)}
          aria-label={label}
          title={label}
        >
          {children}
        </select>
        {hasActiveValue ? (
          <button
            type="button"
            className="btn btn-circle btn-ghost btn-xs absolute right-7 text-base-content/55 hover:text-error"
            onClick={() => onChange(resolvedClearValue)}
            aria-label={`Clear ${label}`}
            title={`Clear ${label}`}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
