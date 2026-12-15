"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

function Table({
  className,
  containerClassName,
  variant = "default",
  framed = true,
  ...props
}: React.ComponentProps<"table"> & {
  containerClassName?: string
  variant?: "default" | "admin"
  framed?: boolean
}) {
  return (
    <div
      data-slot="table-container"
      className={cn(
        "relative w-full min-w-0 overflow-x-auto",
        framed && "rounded-base border-2 border-border bg-secondary-background shadow-shadow",
        containerClassName
      )}
    >
      <table
        data-slot="table"
        data-variant={variant}
        className={cn(
          "group/table w-full caption-bottom text-sm font-base text-foreground",
          className
        )}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "bg-main text-main-foreground group-data-[variant=admin]/table:bg-surface-dim group-data-[variant=admin]/table:text-ink [&_tr]:border-b-2 [&_tr]:border-border",
        className
      )}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t-2 border-border bg-main font-heading text-main-foreground [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b-2 border-border bg-secondary-background transition-colors duration-100 hover:bg-main/20 group-data-[variant=admin]/table:border-b group-data-[variant=admin]/table:border-line group-data-[variant=admin]/table:hover:bg-cream/60 data-[state=selected]:bg-main data-[state=selected]:text-main-foreground",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-12 px-4 text-start align-middle font-heading text-main-foreground group-data-[variant=admin]/table:h-10 group-data-[variant=admin]/table:px-3 group-data-[variant=admin]/table:py-2 group-data-[variant=admin]/table:font-mono group-data-[variant=admin]/table:text-[10px] group-data-[variant=admin]/table:font-bold group-data-[variant=admin]/table:uppercase group-data-[variant=admin]/table:tracking-widest group-data-[variant=admin]/table:text-ink [&:has([role=checkbox])]:pe-0 [&>[role=checkbox]]:translate-y-[2px]",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-4 text-start align-middle group-data-[variant=admin]/table:px-3 group-data-[variant=admin]/table:py-2.5 [&:has([role=checkbox])]:pe-0 [&>[role=checkbox]]:translate-y-[2px]",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-ink-soft my-3 text-sm font-base", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
