export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso))
}

export function formatYear(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: 'UTC' }).format(
    new Date(iso),
  )
}

export function isoDate(iso: string): string {
  return iso.slice(0, 10)
}
