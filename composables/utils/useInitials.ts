// Avatar initials. Thai leading vowels (เ แ โ ใ ไ) are written before the
// consonant they follow, so "ใจดี" starts with จ, not ใ.
const LEADING_VOWELS = /^[เแโใไ]+/

const firstLetter = (name: string) => name.trim().replace(LEADING_VOWELS, '').charAt(0)

export const nameInitials = (firstName: string, lastName: string, fallback = 'SP') =>
  `${firstLetter(firstName)}${firstLetter(lastName)}`.toUpperCase() || fallback
