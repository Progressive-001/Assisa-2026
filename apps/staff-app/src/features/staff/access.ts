// Who may see what in the staff console, shared by the browser and the server (server/staffAuth.ts),
// so both apply the same rules. PRD v1.2 §11: organisation and branch scoping, and a session timeout.

/** A staff account's role: staff work in one branch; managers oversee every branch. */
export type StaffRole = 'staff' | 'manager'

export const STAFF_ROLES: readonly StaffRole[] = ['staff', 'manager']

/** Inactivity before a staff session ends, in the browser and on the server alike. */
export const IDLE_MS = 10 * 60_000

/** The longest a staff session lasts, however active: one working day. */
export const MAX_SESSION_MS = 12 * 60 * 60_000

/** How a role reads on screen. */
export const roleLabel = (role: StaffRole) => (role === 'manager' ? 'Manager' : 'Staff')

/** Managers see every branch's requests; staff only their own branch's. */
export function canSeeBranch(viewer: { branch: string; access?: StaffRole }, branch: string) {
  return viewer.access === 'manager' || viewer.branch === branch
}

/** The requests this person may see, in the same order. Nobody signed in: none. */
export function visibleRequests<R extends { branch: string }>(requests: R[], viewer: { branch: string; access?: StaffRole } | null): R[] {
  if (!viewer) return []
  return requests.filter((r) => canSeeBranch(viewer, r.branch))
}
