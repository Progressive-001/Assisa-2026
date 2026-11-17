import type { AssistedRequest } from '../../types'

/**
 * The box that is being written into right now, if any.
 *
 * `request.pending` is set while Assisa works out what the customer's latest message means, and the
 * box it will land in is the one she just asked about — or the name, or the story, which she asks
 * for before there is a question standing. The form shimmers that box, and on a phone the screen
 * turns to the paper to show it happening, so this one definition decides both.
 */
export function fillingKey(request: AssistedRequest | undefined, live = true): string | undefined {
  if (!live || !request?.pending) return undefined
  if (request.asking) return request.asking.key
  if (request.phase === 'name') return 'customerName'
  if (request.phase === 'story') return 'description'
  return undefined
}
