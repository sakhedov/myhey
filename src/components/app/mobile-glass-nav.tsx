import { TabBar } from "glisse";
import { useNavigate } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";
import type { NavItem } from "./role-nav";
import { useI18n } from "@/lib/i18n";

export default function MobileGlassNav({ items, isActive, moreActive, onMore, dark, label }: {
  items: NavItem[];
  isActive: (to: string) => boolean;
  moreActive: boolean;
  onMore: () => void;
  dark: boolean;
  label: string;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const selected = items.find((item) => isActive(item.to))?.to;
  return (
    <nav className="mobile-glass-nav md:hidden" aria-label={label} data-theme={dark ? "dark" : "light"}>
      <TabBar
        aria-label={label}
        className={`mobile-glass-tabs ${items.length === 3 ? "glass-tabs-four" : ""}`}
        value={selected ?? (moreActive ? "more" : null)}
        items={[
          ...items.map((item) => ({ value: item.to, label: t(item.key), icon: <item.icon aria-hidden /> })),
          { value: "more", label: t("nav.more"), icon: <LayoutGrid aria-hidden /> },
        ]}
        onValueChange={(value) => {
          if (value === "more") onMore();
          else void navigate({ to: value });
        }}
      />
    </nav>
  );
}