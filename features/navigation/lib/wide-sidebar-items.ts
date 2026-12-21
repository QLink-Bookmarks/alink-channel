import type { WideSidebarKey } from "../types";

import { BookCopyIcon, CheckSquare, LucideHome, type LucideIcon } from "lucide-react-native";

type WidePrimaryItem = {
  href: string;
  key: WideSidebarKey;
  label: string;
  icon: LucideIcon;
};

const WIDE_PRIMARY_ITEMS: WidePrimaryItem[] = [
  { href: "/home", key: "home", label: "홈", icon: LucideHome },
  { href: "/links", key: "links", label: "링크", icon: BookCopyIcon },
  { href: "/actions", key: "actions", label: "액션", icon: CheckSquare },
];

export { WIDE_PRIMARY_ITEMS };
export type { WidePrimaryItem };
