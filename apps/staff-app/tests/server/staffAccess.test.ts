// Branch scoping (PRD v1.2 §11): staff see only their own branch's requests; managers see every
// branch's. The console's request lists and the server use the same rule. Synthetic data only.
import { describe, expect, it } from 'vitest'
import { canSeeBranch, roleLabel, visibleRequests } from '../../src/features/staff/access.ts'

const requests = [
  { id: 'AR-1041', branch: 'Ikoyi Branch' },
  { id: 'AR-1040', branch: 'Yaba Branch' },
  { id: 'AR-1039', branch: 'Ikoyi Branch' },
  { id: 'AR-1030', branch: 'Head Office' },
]

describe('who sees which requests', () => {
  it('staff: only their own branch, in the same order', () => {
    expect(visibleRequests(requests, { branch: 'Ikoyi Branch', access: 'staff' }).map((r) => r.id)).toEqual(['AR-1041', 'AR-1039'])
    expect(visibleRequests(requests, { branch: 'Yaba Branch', access: 'staff' }).map((r) => r.id)).toEqual(['AR-1040'])
  })
  it('the demo sign-in (no role given) counts as staff', () => {
    expect(visibleRequests(requests, { branch: 'Yaba Branch' }).map((r) => r.id)).toEqual(['AR-1040'])
  })
  it('managers: every branch, wherever they sit', () => {
    expect(visibleRequests(requests, { branch: 'Head Office', access: 'manager' })).toEqual(requests)
    expect(canSeeBranch({ branch: 'Head Office', access: 'manager' }, 'Yaba Branch')).toBe(true)
  })
  it('nobody signed in: nothing', () => {
    expect(visibleRequests(requests, null)).toEqual([])
  })
  it('roles read plainly on screen', () => {
    expect(roleLabel('staff')).toBe('Staff')
    expect(roleLabel('manager')).toBe('Manager')
  })
})
