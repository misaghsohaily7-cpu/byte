"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"

import { useTheme } from "@/components/system/theme-provider"

function SonnerToaster({ ...props }: ToasterProps) {
  const { theme } = useTheme()

  return (
    <Sonner
      theme={theme}
      style={{ fontFamily: "inherit" }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex items-start gap-3 w-full max-w-[360px] rounded-base border-2 border-border bg-secondary-background p-4 text-sm font-base text-foreground shadow-shadow",
          title: "font-heading text-sm",
          description: "text-xs font-base text-ink-soft",
          actionButton:
            "cursor-pointer rounded-base border-2 border-border bg-main px-2.5 py-1 font-mono text-xs font-heading text-main-foreground transition-colors duration-100 hover:bg-amber",
          cancelButton:
            "cursor-pointer rounded-base border-2 border-border bg-secondary-background px-2.5 py-1 font-mono text-xs font-heading text-foreground transition-colors duration-100 hover:bg-surface-dim",
          error: "border-brand-deep bg-brand/15 text-foreground",
          success: "border-leaf-deep bg-leaf/15 text-foreground",
        },
      }}
      {...props}
    />
  )
}

export { SonnerToaster }
