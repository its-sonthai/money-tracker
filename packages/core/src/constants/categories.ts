import type { Category } from '../types/index.ts';

export const DEFAULT_EXPENSE_CATEGORIES: Category[] = [
  { id: 'exp_food', name: 'Food & Drinks', appliesTo: 'expense', icon: 'utensils', color: '#F97316', isSystem: true, sortOrder: 1 },
  { id: 'exp_groceries', name: 'Groceries', appliesTo: 'expense', icon: 'shopping-basket', color: '#84CC16', isSystem: true, sortOrder: 2 },
  { id: 'exp_transport', name: 'Transportation', appliesTo: 'expense', icon: 'car', color: '#3B82F6', isSystem: true, sortOrder: 3 },
  { id: 'exp_shopping', name: 'Shopping', appliesTo: 'expense', icon: 'shopping-bag', color: '#EC4899', isSystem: true, sortOrder: 4 },
  { id: 'exp_entertainment', name: 'Entertainment', appliesTo: 'expense', icon: 'film', color: '#A855F7', isSystem: true, sortOrder: 5 },
  { id: 'exp_bills', name: 'Bills & Utilities', appliesTo: 'expense', icon: 'zap', color: '#EAB308', isSystem: true, sortOrder: 6 },
  { id: 'exp_housing', name: 'Housing', appliesTo: 'expense', icon: 'home', color: '#6366F1', isSystem: true, sortOrder: 7 },
  { id: 'exp_healthcare', name: 'Healthcare', appliesTo: 'expense', icon: 'heart-pulse', color: '#EF4444', isSystem: true, sortOrder: 8 },
  { id: 'exp_education', name: 'Education', appliesTo: 'expense', icon: 'graduation-cap', color: '#0EA5E9', isSystem: true, sortOrder: 9 },
  { id: 'exp_travel', name: 'Travel', appliesTo: 'expense', icon: 'plane', color: '#14B8A6', isSystem: true, sortOrder: 10 },
  { id: 'exp_personal', name: 'Personal Care', appliesTo: 'expense', icon: 'sparkles', color: '#D946EF', isSystem: true, sortOrder: 11 },
  { id: 'exp_subscriptions', name: 'Subscriptions', appliesTo: 'expense', icon: 'repeat', color: '#8B5CF6', isSystem: true, sortOrder: 12 },
  { id: 'exp_family', name: 'Family', appliesTo: 'expense', icon: 'users', color: '#F59E0B', isSystem: true, sortOrder: 13 },
  { id: 'exp_gifts', name: 'Gifts & Donations', appliesTo: 'expense', icon: 'gift', color: '#F43F5E', isSystem: true, sortOrder: 14 },
  { id: 'exp_transfers', name: 'Transfers', appliesTo: 'transfer', icon: 'arrow-left-right', color: '#64748B', isSystem: true, sortOrder: 15 },
  { id: 'exp_other', name: 'Other', appliesTo: 'expense', icon: 'circle-ellipsis', color: '#94A3B8', isSystem: true, sortOrder: 16 },
];

export const DEFAULT_INCOME_CATEGORIES: Category[] = [
  { id: 'inc_salary', name: 'Salary', appliesTo: 'income', icon: 'briefcase', color: '#10B981', isSystem: true, sortOrder: 101 },
  { id: 'inc_freelance', name: 'Freelance', appliesTo: 'income', icon: 'laptop', color: '#06B6D4', isSystem: true, sortOrder: 102 },
  { id: 'inc_business', name: 'Business', appliesTo: 'income', icon: 'building-2', color: '#059669', isSystem: true, sortOrder: 103 },
  { id: 'inc_investment', name: 'Investment Income', appliesTo: 'income', icon: 'trending-up', color: '#22C55E', isSystem: true, sortOrder: 104 },
  { id: 'inc_cashback', name: 'Cashback', appliesTo: 'income', icon: 'percent', color: '#14B8A6', isSystem: true, sortOrder: 105 },
  { id: 'inc_gifts', name: 'Gifts Received', appliesTo: 'income', icon: 'gift', color: '#F472B6', isSystem: true, sortOrder: 106 },
  { id: 'inc_refunds', name: 'Refunds', appliesTo: 'income', icon: 'rotate-ccw', color: '#38BDF8', isSystem: true, sortOrder: 107 },
  { id: 'inc_other', name: 'Other Income', appliesTo: 'income', icon: 'plus-circle', color: '#64748B', isSystem: true, sortOrder: 108 },
];

export const DEFAULT_SUBCATEGORIES: Category[] = [
  { id: 'sub_coffee', name: 'Coffee & Tea', parentId: 'exp_food', appliesTo: 'expense', icon: 'coffee', color: '#F97316', isSystem: true, sortOrder: 1 },
  { id: 'sub_dining', name: 'Dining Out', parentId: 'exp_food', appliesTo: 'expense', icon: 'utensils', color: '#FB923C', isSystem: true, sortOrder: 2 },
  { id: 'sub_delivery', name: 'Food Delivery', parentId: 'exp_food', appliesTo: 'expense', icon: 'bike', color: '#EA580C', isSystem: true, sortOrder: 3 },
  { id: 'sub_ridehail', name: 'Ride-Hailing', parentId: 'exp_transport', appliesTo: 'expense', icon: 'car', color: '#3B82F6', isSystem: true, sortOrder: 1 },
  { id: 'sub_fuel', name: 'Fuel & Parking', parentId: 'exp_transport', appliesTo: 'expense', icon: 'fuel', color: '#2563EB', isSystem: true, sortOrder: 2 },
  { id: 'sub_electric', name: 'Electricity & Water', parentId: 'exp_bills', appliesTo: 'expense', icon: 'zap', color: '#EAB308', isSystem: true, sortOrder: 1 },
  { id: 'sub_internet', name: 'Internet & Mobile', parentId: 'exp_bills', appliesTo: 'expense', icon: 'wifi', color: '#CA8A04', isSystem: true, sortOrder: 2 },
];

export const DEFAULT_CATEGORIES: Category[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
  ...DEFAULT_SUBCATEGORIES,
];

export const ONE_TAP_QUICK_CATEGORY_IDS = [
  'exp_food',
  'exp_shopping',
  'exp_transport',
  'exp_transfers',
  'exp_other',
] as const;
