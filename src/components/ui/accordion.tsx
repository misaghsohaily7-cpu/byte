"use client"

import * as React from "react"
import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

export type AccordionVariant = "mustard" | "surface" | "subtle"

const AccordionVariantContext = React.createContext<AccordionVariant>("mustard")

function Accordion({
  variant = "mustard",
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Root> & {
  variant?: AccordionVariant
}) {
  return (
    <AccordionVariantContext.Provider value={variant}>
      <AccordionPrimitive.Root data-slot="accordion" data-variant={variant} {...props} />
    </AccordionVariantContext.Provider>
  )
}

function AccordionItem({
  className,
  variant: itemVariant,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Item> & {
  variant?: AccordionVariant
}) {
  const ctxVariant = React.useContext(AccordionVariantContext)
  const variant = itemVariant ?? ctxVariant
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      data-variant={variant}
      className={cn(
        variant === "subtle"
          ? "border-0 border-t-2 border-line pt-1"
          : variant === "surface"
            ? "overflow-x-hidden rounded-base border-2 border-border bg-secondary-background shadow-hard-sm"
            : "overflow-x-hidden rounded-base border-2 border-border shadow-shadow",
        className
      )}
      {...props}
    />
  )
}

function AccordionTrigger({
  className,
  children,
  variant: triggerVariant,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Trigger> & {
  variant?: AccordionVariant
}) {
  const ctxVariant = React.useContext(AccordionVariantContext)
  const variant = triggerVariant ?? ctxVariant
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        data-variant={variant}
        className={cn(
          "flex flex-1 cursor-pointer items-center justify-between gap-4 border-border text-start font-heading transition-all duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50 [&[data-state=open]>svg:last-child]:rotate-180",
          variant === "subtle"
            ? "min-h-11 rounded-base bg-transparent px-1 py-2 text-xs text-foreground hover:bg-surface-dim/60 data-[state=open]:border-b data-[state=open]:border-line data-[state=open]:rounded-b-none"
            : variant === "surface"
              ? "min-h-12 bg-secondary-background px-4 py-3 text-base text-foreground hover:bg-surface-dim data-[state=open]:rounded-b-none data-[state=open]:border-b-2 sm:px-5"
              : "bg-main px-5 py-4 text-base text-main-foreground data-[state=open]:rounded-b-none data-[state=open]:border-b-2",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown className="pointer-events-none size-5 shrink-0 transition-transform duration-100" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  )
}

function AccordionContent({
  className,
  children,
  variant: contentVariant,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Content> & {
  variant?: AccordionVariant
}) {
  const ctxVariant = React.useContext(AccordionVariantContext)
  const variant = contentVariant ?? ctxVariant
  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      data-variant={variant}
      className={cn(
        "overflow-hidden text-sm font-base text-foreground transition-all duration-100 data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down",
        variant === "subtle" ? "bg-transparent" : "bg-secondary-background",
      )}
      {...props}
    >
      <div className={cn(variant === "subtle" ? "py-3" : "p-4", className)}>{children}</div>
    </AccordionPrimitive.Content>
  )
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
