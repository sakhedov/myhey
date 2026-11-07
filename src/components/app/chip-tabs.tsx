import { motion } from "motion/react";
import { useId } from "react";

export function ChipTabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { id: T; label: string; dot?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  label: (id: T) => string;
}) {
  const layoutId = useId();
  return (
    <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div role="tablist" className="inline-flex gap-1 rounded-full bg-muted/70 p-1">
        {items.map((it) => {
          const active = it.id === value;
          return (
            <button
              key={it.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(it.id)}
              className={`relative flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors active:scale-95 ${
                active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {active ? (
                <motion.span
                  layoutId={layoutId}
                  className="absolute inset-0 rounded-full bg-primary shadow-sm"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              {it.dot ? <span className="relative h-1.5 w-1.5 rounded-full bg-destructive" /> : null}
              <span className="relative">{label(it.id)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
