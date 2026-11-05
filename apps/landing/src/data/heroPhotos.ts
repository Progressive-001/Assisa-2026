// Made by scripts/hero-photos.mjs. Run it again (and bump its VERSION) when the photos change.
export const HERO_PHOTO_BASE = '/hero/v1'
export const HERO_PHOTO_WIDTHS = [640,1024,1536]

/** Width over height, and a tiny blurred preview shown while the photo loads. */
export const HERO_PHOTOS = {
  branch: {
    ratio: 1.5,
    preview: 'data:image/webp;base64,UklGRhgBAABXRUJQVlA4IAwBAAAQBwCdASooABsAPt1eqFAopKOiqrgKARAbiUAWI912pwDs7MCmsHM9EzFOdEAYA2W+UlcPgTqj+PpxnBWrNiEUAAD72Lz3MMbXaLX8vmzPTj9P0VtwP9ePyildHfHvWVVuKoyIS2h3leUPQRwNohAk8JHRbbC3xzEN9hiGIGXXnHz20sjz4GnMzAdovrk5o3lJAMACSTEBse48MCYAB0+cGG4r+D+AMj1OJVdDl+KdmcnvDVJDG1/mBoNiPDP1PWEo4cjwkhVWIqo7Awo51mWQas+9lvtt60mW6Z7m0rdgrvqGbyHCcIshf1JIA0OdBzUQEcEwL0bmq4T7g/5ITDOGxQ4fqXMeuxuIyAAA'
  },
  desk: {
    ratio: 1.5,
    preview: 'data:image/webp;base64,UklGRgwBAABXRUJQVlA4IAABAABQBwCdASooABsAPt1kqVAopSOipWzJEBuJZAC7Muu6L0AATs6FxToO6Lgt3VH+P6ofcS2fz+f6De5JlsQDYXBkIFAAAN5Rj1+zf3hHNuo2TeYnKNrTBgFqkKNpmXibkD+V5fOJ5s+bn7wR7kxcQCobDGOK3xxUY8PU68BpjQaajNX1h/CiE00ZuC7X1JRuZTR40WN0HmD/Ytvh+xih/fzDVb3XvmoTAmch+8ECWEoT3DVbwvmysEuaIkE7mHiVE0wM7vhp3OTkqNr8bxrhKVUaJ5syvQUF8IrSWeSzhXN+8lc5EAAwDbhaKUdHt+KbkS77euWbO4bAHZxc8qZ8NXAA'
  }
} as const
