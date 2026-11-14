import { ChartNoAxesColumn, House, Scale, Settings2, Shapes, Timer, type LucideIcon } from "lucide-react";
import type { Messages } from "@/i18n";

export interface NavItem {
  href: string;
  icon: LucideIcon;
  short: (m: Messages) => string;
  long: (m: Messages) => string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", icon: House, short: (m) => m.nav.dashboard, long: (m) => m.nav.dashboard },
  { href: "/focus", icon: Timer, short: (m) => m.nav.focus, long: (m) => m.nav.focusLong },
  { href: "/training", icon: Shapes, short: (m) => m.nav.training, long: (m) => m.nav.trainingLong },
  { href: "/balance", icon: Scale, short: (m) => m.nav.balance, long: (m) => m.nav.balanceLong },
  { href: "/insights", icon: ChartNoAxesColumn, short: (m) => m.nav.insights, long: (m) => m.nav.insightsLong },
];

export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  icon: Settings2,
  short: (m) => m.nav.settings,
  long: (m) => m.nav.settings,
};

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
