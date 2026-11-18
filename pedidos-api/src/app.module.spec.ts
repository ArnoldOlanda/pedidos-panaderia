import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Every entity of the codebase has to be registered in the application.
 *
 * The metadata of an entity lives in the data source, and a repository of an
 * unregistered entity fails at runtime, not at boot: the injection succeeds,
 * and the first query that touches the entity throws "No metadata for X was
 * found". A unit test with a mocked repository never sees it, because the
 * mock does not need the metadata.
 *
 * This spec is the guard: it reads the entity files of the repository and
 * checks that none of them is missing from the list of the application.
 */

const SRC = __dirname;

/** The entity classes of the codebase, read from the files themselves. */
function entityClasses(): string[] {
  const files = readdirSync(join(SRC, 'modules'), {
    withFileTypes: true,
    recursive: true,
  })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.entity.ts'))
    .map((entry) => join(entry.parentPath, entry.name));

  const names: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const match = source.match(/export class (\w+)/);
    if (match) {
      names.push(match[1]);
    }
  }
  return names;
}

/** The entity names listed in the `entities: [...]` array of a file. */
function listedEntities(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const block = source.match(/entities:\s*\[([\s\S]*?)\]/);
  if (!block) return [];
  return Array.from(block[1].matchAll(/(\w+)\s*,/g)).map((m) => m[1]);
}

describe('the entities of the application', () => {
  it('registers every entity of the codebase in the Nest data source', () => {
    const registered = listedEntities(join(SRC, 'app.module.ts'));

    for (const name of entityClasses()) {
      expect(registered).toContain(name);
    }
  });

  it('registers every entity of the codebase in the CLI data source', () => {
    // The CLI is what runs the migrations: an entity that is missing there
    // is an entity that the migrations do not know about.
    const registered = listedEntities(join(SRC, 'database', 'data-source.ts'));

    for (const name of entityClasses()) {
      expect(registered).toContain(name);
    }
  });
});
