import Link from '../atoms/Link'
import BrandMark from '../atoms/BrandMark'

type BrandLogoProps = {
  to: string
  label?: string
}

export default function BrandLogo({ to, label }: BrandLogoProps) {
  return (
    <Link className="logo" to={to} aria-label={label}>
      <BrandMark />
      Assista
    </Link>
  )
}
