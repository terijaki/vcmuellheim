import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MIGRATION_FILENAME_PATTERN } from "./constants";
import { isDefinedMigration, type DefinedMigration } from "./define-migration";

const migrationsDir = path.dirname(fileURLToPath(import.meta.url));

export function migrationsDirectoryPath(): string {
  return migrationsDir;
}

export async function listMigrationModuleFilenames(): Promise<string[]> {
  const entries = await readdir(migrationsDir);
  return entries.filter((name) => MIGRATION_FILENAME_PATTERN.test(name)).sort();
}

export async function loadMigrationFromFilename(
  filename: string,
): Promise<{ filename: string; migration: DefinedMigration }> {
  const modulePath = path.join(migrationsDir, filename);
  const imported: { default?: unknown } = await import(modulePath);
  const migration = imported.default;
  if (!isDefinedMigration(migration)) {
    throw new Error(
      `${filename}: default export must be created with defineMigration(...) (valid id, phase, risk, description, dryRun, apply)`,
    );
  }
  const idFromName = filename.replace(/\.ts$/, "");
  if (migration.id !== idFromName) {
    throw new Error(
      `${filename}: migration.id "${migration.id}" must equal filename stem "${idFromName}"`,
    );
  }
  return { filename, migration };
}

export async function loadAllMigrations(): Promise<
  { filename: string; migration: DefinedMigration }[]
> {
  const filenames = await listMigrationModuleFilenames();
  const loaded: { filename: string; migration: DefinedMigration }[] = [];
  for (const filename of filenames) {
    loaded.push(await loadMigrationFromFilename(filename));
  }
  return loaded;
}
