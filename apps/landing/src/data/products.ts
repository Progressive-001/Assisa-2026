// Assisa is the company; these are its products. Each one has its own page at /products/<slug>, and
// the menu and the footer list them from here, so a second product is one more entry.

export type Product = {
  slug: string
  name: string
  /** One line for the menu. */
  blurb: string
  to: string
}

export const ASSISA_AGENT: Product = {
  slug: 'assisa-agent',
  name: 'Assisa Agent',
  blurb: 'Customers say what they need. It fills the bank’s form.',
  to: '/products/assisa-agent',
}

export const PRODUCTS: Product[] = [ASSISA_AGENT]
