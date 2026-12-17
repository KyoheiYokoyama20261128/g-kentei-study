import { CorruptDataError, NewerSchemaVersionError, UnsupportedSchemaVersionError } from './errors';
import { isRecord } from './fieldReaders';

/**
 * 保存データのレコードの移行（design.md 3.4）。**IndexedDB の版を上げるときと、バックアップの読み込みで同じ関数を使う**。
 * 「版 n のレコード → 版 n+1」の関数をストアごとに並べる（キーは移行「元」の版）。その版でストアの形が変わらなければ書かない
 */
export type RawRecord = Record<string, unknown>;
export type RecordMigration = (record: RawRecord) => RawRecord;
export type RecordMigrations = Readonly<Record<string, Readonly<Record<number, RecordMigration>>>>;

/**
 * 今はまだ版1だけなので空。版2で answers の形を変えるなら `answers: { 1: (r) => ({ ...r, … }) }` のように足す。
 * バックアップファイルの settings（端末の設定の一部。design.md 3.7）もファイルの schemaVersion で、ここの `settings` で移行する
 */
export const RECORD_MIGRATIONS: RecordMigrations = {};

/**
 * store のレコードを fromVersion の形から toVersion の形にする。
 * 形が壊れていれば CorruptDataError、fromVersion がアプリより新しければ NewerSchemaVersionError
 */
export function migrateRecord(
  store: string,
  raw: unknown,
  fromVersion: number,
  toVersion: number,
  migrations: RecordMigrations = RECORD_MIGRATIONS,
): RawRecord {
  if (!isRecord(raw)) throw new CorruptDataError(`${store} のレコードの形式が不正です`);
  if (!Number.isInteger(fromVersion) || fromVersion < 1) throw new UnsupportedSchemaVersionError(fromVersion);
  if (fromVersion > toVersion) throw new NewerSchemaVersionError(fromVersion);
  let record = raw;
  for (let v = fromVersion; v < toVersion; v++) {
    const migrate = migrations[store]?.[v];
    if (migrate !== undefined) record = migrate(record);
  }
  return record;
}
