// libraries
import * as fs from 'fs';
import * as path from 'path';

type Constructor = abstract new (...args: never[]) => object;

// TypeORM loads entities and migrations with `require`, which cannot read .ts files under Vitest. Importing them
// through Vitest transpiles them (SWC), so the tests use the very same classes as the application.
export async function loadClasses(directory: string, suffix: string): Promise<Constructor[]> {
  const files = fs
    .readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(suffix))
    .sort();

  const classes: Constructor[] = [];
  for (const file of files) {
    const loaded = (await import(path.join(directory, file))) as Record<string, unknown>;
    classes.push(...Object.values(loaded).filter((value): value is Constructor => typeof value === 'function'));
  }
  return classes;
}

export const ENTITIES_DIRECTORY = path.resolve(__dirname, '..', 'repositories');
export const MIGRATIONS_DIRECTORY = path.resolve(__dirname, '..', 'infrastructure', 'database', 'migrations');
