import { describe, expect, it } from 'vitest';
import { CorruptDataError, NewerSchemaVersionError, UnsupportedSchemaVersionError } from './errors';
import { migrateRecord, RECORD_MIGRATIONS, type RecordMigrations } from './migrations';

const migrations: RecordMigrations = {
  answers: {
    1: (r) => ({ ...r, v2: true }),
    2: (r) => ({ ...r, v3: true }),
  },
};

describe('migrateRecord', () => {
  it('元の版から1つずつ今の版の形にする（その版で形が変わらないストアはそのまま）', () => {
    expect(migrateRecord('answers', { id: 'a' }, 1, 3, migrations)).toEqual({ id: 'a', v2: true, v3: true });
    expect(migrateRecord('answers', { id: 'a' }, 2, 3, migrations)).toEqual({ id: 'a', v3: true });
    expect(migrateRecord('answers', { id: 'a' }, 3, 3, migrations)).toEqual({ id: 'a' });
    expect(migrateRecord('questions', { id: 'q' }, 1, 3, migrations)).toEqual({ id: 'q' });
  });

  it('アプリより新しい形式は NewerSchemaVersionError、壊れた形・知らない版は CorruptDataError', () => {
    expect(() => migrateRecord('answers', { id: 'a' }, 4, 3, migrations)).toThrow(NewerSchemaVersionError);
    expect(() => migrateRecord('answers', ['a'], 1, 3, migrations)).toThrow(CorruptDataError);
    expect(() => migrateRecord('answers', { id: 'a' }, 0, 3, migrations)).toThrow(UnsupportedSchemaVersionError);
  });

  it('今は版1だけなので、移行は無い', () => {
    expect(RECORD_MIGRATIONS).toEqual({});
  });
});
