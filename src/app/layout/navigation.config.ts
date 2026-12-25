import { MenuItemProps } from './main-layout/menu-item/menu-item.model';

export const NAVIGATION_ITEMS: MenuItemProps[] = [
  {
    icon: 'people',
    label: 'Users',
    route: '/users',
    adminOnly: true,
    mobileTab: true,
  },
  {
    icon: 'business',
    label: 'Travel Agencies',
    shortLabel: 'Agencies',
    route: '/travel-agencies',
    mobileTab: true,
  },
  {
    icon: 'directions_car',
    label: 'Car Services',
    route: '/car-services',
    mobileTab: true,
  },
  {
    icon: 'settings',
    label: 'Settings',
    route: '/settings',
  },
];
