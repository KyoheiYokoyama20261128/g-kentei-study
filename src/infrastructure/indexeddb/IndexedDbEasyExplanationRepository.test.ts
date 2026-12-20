import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import type { EasyExplanation } from '../../domain/question/EasyExplanation';
import type { EasyExplanationRepository } from '../../domain/question/EasyExplanationRepository';
import { readEasyExplanationFile } from '../../domain/question/easyExplanationFile';
import { FakeBroadcastBus } from '../../testing/FakeBroadcastBus';
import { fictionalEasyFileText } from '../../testing/fictionalEasyExplanations';
import { InMemoryEasyExplanationRepository } from '../repository/InMemoryEasyExplanationRepository';
import { easyExplanationFromRecord, easyExplanationToRecord } from '../serialization/EasyExplanationMapper';
import { CorruptDataError } from '../serialization/errors';
import { BroadcastChangeChannel } from './changeChannel';
import { openAppDatabase, STORES } from './database';
import { IndexedDbEasyExplanationRepository } from './IndexedDbEasyExplanationRepository';

const NOW = new Date('2026-12-20T03:00:00.000Z');

function explanations(items: { questionId: string; correctKey: 'a' | 'b' | 'c' | 'd' }[], fileId?: string): EasyExplanation[] {
  return [...readEasyExplanationFile(fictionalEasyFileText(items, { fileId }), NOW).explanations];
}

const snapshots = (map: Map<string, EasyExplanation>) => [...map.values()].map((e) => e.toSnapshot());

function describeContract(name: string, create: () => EasyExplanationRepository) {
  describe(`${name}: EasyExplanationRepository の約束`, () => {
    it('問題 ID ごとに保存し、同じ ID は置き換え、ほかは残す', async () => {
      const repo = create();
      await repo.saveAll(explanations([{ questionId: 'GK01-0001', correctKey: 'a' }, { questionId: 'T1-0001', correctKey: 'b' }]));
      const later = explanations([{ questionId: 'GK01-0001', correctKey: 'c' }], '11111111-2222-4333-8444-555555555555');
      await repo.saveAll(later);
      const all = await repo.findAll();
      expect([...all.keys()].sort()).toEqual(['GK01-0001', 'T1-0001']);
      expect(all.get(later[0]!.questionId)!.toSnapshot()).toEqual(later[0]!.toSnapshot());
    });

    it('すべて消せ、保存・削除を知らせる', async () => {
      const repo = create();
      const listener = vi.fn();
      const unsubscribe = repo.subscribe(listener);
      await repo.saveAll(explanations([{ questionId: 'GK02-0003', correctKey: 'd' }]));
      await repo.deleteAll();
      expect((await repo.findAll()).size).toBe(0);
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
    });
  });
}

describeContract('InMemoryEasyExplanationRepository', () => new InMemoryEasyExplanationRepository());
describeContract('IndexedDbEasyExplanationRepository', () => new IndexedDbEasyExplanationRepository(openAppDatabase(new IDBFactory())));

describe('IndexedDbEasyExplanationRepository', () => {
  it('開き直しても同じものが読める（往復）', async () => {
    const factory = new IDBFactory();
    const saved = explanations([{ questionId: 'GK01-0001', correctKey: 'a' }, { questionId: 'GK06-0150', correctKey: 'b' }]);
    await new IndexedDbEasyExplanationRepository(openAppDatabase(factory)).saveAll(saved);
    const reopened = await new IndexedDbEasyExplanationRepository(openAppDatabase(factory)).findAll();
    expect(snapshots(reopened)).toEqual(saved.map((e) => e.toSnapshot()));
  });

  it('壊れたレコードは読み飛ばし、ログに中身を出さない', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = { warn: vi.fn() };
    const repo = new IndexedDbEasyExplanationRepository(db, { logger });
    await repo.saveAll(explanations([{ questionId: 'GK01-0001', correctKey: 'a' }]));
    await db.run([STORES.easyExplanations], 'readwrite', async (tx) => {
      tx.objectStore(STORES.easyExplanations).put({ questionId: 'GK01-0002', body: '架空の壊れた文' });
    });
    const fresh = new IndexedDbEasyExplanationRepository(db, { logger });
    expect([...(await fresh.findAll()).keys()]).toEqual(['GK01-0001']);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('架空');
  });

  it('別のタブの保存を知らせを受けて読み直す', async () => {
    const factory = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const a = new IndexedDbEasyExplanationRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const b = new IndexedDbEasyExplanationRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    expect((await b.findAll()).size).toBe(0);
    const listener = vi.fn();
    b.subscribe(listener);
    await a.saveAll(explanations([{ questionId: 'GK03-0010', correctKey: 'c' }]));
    expect(listener).toHaveBeenCalled();
    expect((await b.findAll()).size).toBe(1);
  });
});

describe('EasyExplanationMapper', () => {
  it('レコードとの往復で同じになる', () => {
    const [explanation] = explanations([{ questionId: 'T2-0007', correctKey: 'd' }]);
    const record = easyExplanationToRecord(explanation!);
    expect(record.importedAt).toBe(NOW.toISOString());
    expect(easyExplanationFromRecord(JSON.parse(JSON.stringify(record))).toSnapshot()).toEqual(explanation!.toSnapshot());
  });

  it('形が違えば CorruptDataError（文言に中身を入れない）', () => {
    const record = easyExplanationToRecord(explanations([{ questionId: 'T2-0007', correctKey: 'd' }])[0]!);
    expect(() => easyExplanationFromRecord({ ...record, correctKey: 'z' })).toThrow(CorruptDataError);
    expect(() => easyExplanationFromRecord({ ...record, terms: 'x' })).toThrow(CorruptDataError);
    try {
      easyExplanationFromRecord({ ...record, body: '' });
    } catch (e) {
      expect(String(e)).not.toContain('架空');
    }
  });
});
