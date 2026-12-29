import type { Role, User } from '@/lib/domain/types';

/** Fictional staff. A real deployment would replace this and the picker with single sign-on. */
export const USERS: User[] = [
  { id: 'maya', name: 'Maya Chen', email: 'maya.chen@example.edu', role: 'marketing' },
  { id: 'jordan', name: 'Jordan Ellis', email: 'jordan.ellis@example.edu', role: 'marketing' },
  { id: 'priya', name: 'Priya Nair', email: 'priya.nair@example.edu', role: 'admissions_advisor' },
];

export const ROLE_LABELS: Record<Role, string> = {
  marketing: 'Marketing',
  admissions_advisor: 'Admissions advisor',
};

export function canUsePlanner(user: User): boolean {
  return user.role === 'marketing';
}
