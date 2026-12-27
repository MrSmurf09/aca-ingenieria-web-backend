// The `createdAt` columns are `timestamp` (no zone) and hold UTC. Passing a JS Date as a query parameter lets the driver
// write it in the local time of the Node process, which is not UTC on a developer machine: the same filter then answers
// different rows depending on where it runs. An explicit UTC text, cast in SQL, answers the same everywhere.
export const toUtcTimestamp = (date: Date): string => date.toISOString().slice(0, 19).replace('T', ' ');
