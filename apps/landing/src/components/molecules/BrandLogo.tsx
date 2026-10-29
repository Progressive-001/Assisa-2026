import BrandMark from '../atoms/BrandMark'

type BrandLogoProps = {
  href: string
  label?: string
}

export default function BrandLogo({ href, label }: BrandLogoProps) {
  return (
    <a className="logo" href={href} aria-label={label}>
      <BrandMark />
      Assista
    </a>
  )
}
