import type { ReactNode } from 'react'
import { privacyUrl } from '../../features/guest/site'

/** What we promise about the details a form sends. Shown under its button. */
export const PRIVACY_PROMISE = 'We use these details only to reply to you about Assisa. We never sell them or share them for marketing.'

/** One quiet line under a form's button: how its details are used, with a link to the privacy page
 *  (left out when the public site's address isn't known: never a link that leads to the staff sign-in). */
export default function PrivacyNote({ children = PRIVACY_PROMISE, href = privacyUrl(), className }: { children?: ReactNode; href?: string; className?: string }) {
  return (
    <p className={['privacy-note', className].filter(Boolean).join(' ')}>
      {children}
      {href && (
        <>
          {' '}
          <a href={href} target="_blank" rel="noopener">How we handle your data</a>
        </>
      )}
    </p>
  )
}
