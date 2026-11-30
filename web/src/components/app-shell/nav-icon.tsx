import type { NavIconName } from "@/lib/nav";
import {
  BellIcon,
  BuildingIcon,
  CalendarIcon,
  DashboardIcon,
  HistoryIcon,
  LicenceIcon,
  PinIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/ui/icons";

const icons = {
  dashboard: DashboardIcon,
  calendar: CalendarIcon,
  companies: BuildingIcon,
  branches: PinIcon,
  licences: LicenceIcon,
  history: HistoryIcon,
  notifications: BellIcon,
  staff: UsersIcon,
  settings: SettingsIcon,
} satisfies Record<NavIconName, unknown>;

export function NavIcon({ name }: { name: NavIconName }) {
  const Component = icons[name];
  return <Component />;
}
