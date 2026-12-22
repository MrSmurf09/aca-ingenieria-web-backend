// Dates and times as people in the building see them, whatever the server's time zone. Both sort as text.
const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', ...options }).format(new Date());

export const today = (): string => format({});
export const timeNow = (): string => format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
