import { NAVIGATION_ITEMS } from "@/core/config/navigation";

export const adminLabels: Record<string, string> = {
  "/dashboard": "Home",
  "/exams": "Tests",
  "/evaluate-marks": "Enter marks",
  "/analysis": "Reports",
  "/announcements": "Notices",
  "/staff": "Staff",
  "/audit-trail": "Activity log",
  "/system-settings": "System settings",
  "/settings": "My profile",
};

const people = ["/students", "/teachers", "/staff"];
const school = ["/classes", "/subjects", "/exams", "/attendance", "/marks", "/evaluate-marks", "/analysis", "/announcements", "/leaderboard"];
const system = ["/centers", "/admins", "/permissions", "/audit-trail", "/security", "/system-settings", "/settings"];

export function adminSections(section: string) {
  if (section === "people") return [{ title: "People", hrefs: people }];
  if (section === "system") return [
    { title: "System tools", hrefs: system },
    { title: "People", hrefs: people },
    { title: "School work", hrefs: school },
  ];
  return [
    { title: "School work", hrefs: school },
    { title: "People", hrefs: people },
    { title: "Settings", hrefs: system },
  ];
}

export function adminItem(href: string) {
  const item = NAVIGATION_ITEMS.find((match) => match.href === href);
  return item && { ...item, title: adminLabels[href] || item.title };
}
