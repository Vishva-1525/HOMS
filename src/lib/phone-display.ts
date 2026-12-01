/** Split stored staff/student phone fields that may hold multiple numbers. */
export function parsePhoneList(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return []
  return raw
    .split(/[,;/|]+|\s{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export function formatPhoneList(raw: string | null | undefined): string {
  const phones = parsePhoneList(raw)
  if (phones.length === 0) return '-'
  return phones.join(' · ')
}

export function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '')
  return digits ? `tel:${digits}` : '#'
}
