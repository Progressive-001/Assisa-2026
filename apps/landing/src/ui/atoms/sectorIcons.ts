import type { NavIconName } from './NavIcon'

/** The line icon for each sector, by its page slug. */
export const SECTOR_ICON: Record<string, NavIconName> = {
  banking: 'bank',
  insurance: 'umbrella',
  healthcare: 'health',
  telecom: 'phone',
  government: 'gov',
  utilities: 'bolt',
  education: 'school',
}
