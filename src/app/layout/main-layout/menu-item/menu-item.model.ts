export interface MenuItemProps {
  icon?: string;
  label: string;
  /** Short label for small places: the mobile tab bar and the "More" sheet. */
  shortLabel?: string;
  /** Show this item in the mobile tab bar. The other items go to the "More" sheet. */
  mobileTab?: boolean;
  route?: string | null;
  expanded?: boolean;
  active?: boolean;
  children?: Array<MenuItemProps>;
  hidden?: boolean;
  adminOnly?: boolean;
}
