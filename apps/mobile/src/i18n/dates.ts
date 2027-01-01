const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const momentFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** In the time zone of the phone (design.md §8). */
export const day = (iso: string): string => dayFormat.format(new Date(iso));
export const moment = (iso: string): string => momentFormat.format(new Date(iso));
