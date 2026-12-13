import { cn } from "@/lib/utils"

interface SectionHeadingProps {
  eyebrow?: string
  title: string
  description?: string
  align?: "left" | "center"
  className?: string
}

export function SectionHeading({ eyebrow, title, description, align = "center", className }: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        align === "center" ? "items-center text-center" : "items-start text-left",
        className,
      )}
    >
      {eyebrow && <span className="text-xs font-medium uppercase tracking-caps-wide text-primary">{eyebrow}</span>}
      <h2 className="font-serif text-3xl text-foreground text-balance md:text-4xl">{title}</h2>
      {description && (
        <p className="max-w-2xl text-pretty leading-relaxed text-muted-foreground">{description}</p>
      )}
    </div>
  )
}
