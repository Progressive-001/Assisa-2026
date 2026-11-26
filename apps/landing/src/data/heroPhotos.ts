// Made by scripts/hero-photos.mjs. Run it again (and bump its VERSION) when the photos change.
export const HERO_PHOTO_BASE = '/hero/v1'
export const HERO_PHOTO_WIDTHS = [640,1024,1536]

/** Width over height, and a tiny blurred preview shown while the photo loads. */
export const HERO_PHOTOS = {
  branch: {
    ratio: 1.5,
    preview: 'data:image/webp;base64,UklGRhgBAABXRUJQVlA4IAwBAAAQBwCdASooABsAPt1eqFAopKOiqrgKARAbiUAWI912pwDs7MCmsHM9EzFOdEAYA2W+UlcPgTqj+PpxnBWrNiEUAAD72Lz3MMbXaLX8vmzPTj9P0VtwP9ePyildHfHvWVVuKoyIS2h3leUPQRwNohAk8JHRbbC3xzEN9hiGIGXXnHz20sjz4GnMzAdovrk5o3lJAMACSTEBse48MCYAB0+cGG4r+D+AMj1OJVdDl+KdmcnvDVJDG1/mBoNiPDP1PWEo4cjwkhVWIqo7Awo51mWQas+9lvtt60mW6Z7m0rdgrvqGbyHCcIshf1JIA0OdBzUQEcEwL0bmq4T7g/5ITDOGxQ4fqXMeuxuIyAAA'
  }
} as const
