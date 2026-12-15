"use client";

import type { ReactNode } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const EMPTY_VALUE_SENTINEL = "__byte_select_empty__";

export interface FieldSelectOption {
  value: string;
  label: ReactNode;
}

export interface FieldSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: FieldSelectOption[];
  dir?: "rtl" | "ltr";
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  id?: string;
  placeholder?: string;
  className?: string;
  contentClassName?: string;
}

/**
 * Unified Neobrutalism form select built on the shared Radix Select family.
 * Adapts optional empty-string options without breaking Radix Select's item
 * contract, replacing legacy HTML <select> and <NativeSelect> instances.
 */
export function FieldSelect({
  value,
  onValueChange,
  options,
  dir,
  disabled,
  ariaLabel,
  ariaLabelledBy,
  id,
  placeholder,
  className,
  contentClassName,
}: FieldSelectProps) {
  const mappedValue = value === "" ? EMPTY_VALUE_SENTINEL : value;
  const selected = options.find((opt) => opt.value === value);

  return (
    <Select
      dir={dir}
      disabled={disabled}
      value={mappedValue}
      onValueChange={(next) => onValueChange(next === EMPTY_VALUE_SENTINEL ? "" : next)}
    >
      <SelectTrigger
        id={id}
        dir={dir}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn("h-11 w-full min-w-0 font-mono text-sm font-bold", className)}
      >
        <SelectValue placeholder={placeholder}>
          {selected ? selected.label : placeholder}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className={contentClassName}>
        {options.map((opt) => (
          <SelectItem
            key={opt.value === "" ? EMPTY_VALUE_SENTINEL : opt.value}
            value={opt.value === "" ? EMPTY_VALUE_SENTINEL : opt.value}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
