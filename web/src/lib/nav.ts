export type NavIconName =
  | "dashboard"
  | "calendar"
  | "companies"
  | "branches"
  | "licences"
  | "history"
  | "notifications"
  | "staff"
  | "settings";

export type NavItem = {
  label: string;
  icon: NavIconName;
  /** Route. Items whose page does not exist yet are marked ready: false. */
  href: string;
  ready: boolean;
};

export type NavGroup = { title: string; items: NavItem[] };

/**
 * The sidebar. When a later phase builds a page, flip its `ready` to true
 * and it becomes a real link. Nothing links to a page that does not exist.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", icon: "dashboard", href: "/dashboard", ready: true },
      { label: "Calendar", icon: "calendar", href: "/calendar", ready: true },
    ],
  },
  {
    title: "Manage",
    items: [
      { label: "Companies", icon: "companies", href: "/companies", ready: true },
      { label: "Branches", icon: "branches", href: "/branches", ready: true },
      { label: "LTO records", icon: "licences", href: "/ltos", ready: true },
      { label: "Renewal history", icon: "history", href: "/renewals", ready: true },
    ],
  },
  {
    title: "System",
    items: [
      { label: "Notifications", icon: "notifications", href: "/notifications", ready: true },
      { label: "Staff", icon: "staff", href: "/staff", ready: true },
      { label: "Settings", icon: "settings", href: "/settings", ready: true },
    ],
  },
];

/** True when `pathname` is the item's page or inside it (/companies/12). */
export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
