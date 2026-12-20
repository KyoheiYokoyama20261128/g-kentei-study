import { describe, expect, it } from 'vitest';
import { InMemoryEasyExplanationRepository } from '../../infrastructure/repository/InMemoryEasyExplanationRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { FixedClock } from '../../testing/fakes';
import { fictionalEasyFileText } from '../../testing/fictionalEasyExplanations';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { SerialExecutor } from '../SerialExecutor';
import { EasyExplanationService } from './EasyExplanationService';

const NOW = new Date('2026-12-20T03:00:00.000Z');

async function setup() {
  const questions = new InMemoryQuestionRepository();
  const book = fictionalBook('GK01', [1, 2]);
  await questions.saveTextbook(book.textbook, book.questions);
  const repo = new InMemoryEasyExplanationRepository();
  const service = new EasyExplanationService(repo, questions, new FixedClock(NOW), new SerialExecutor());
  const [q1, q2] = book.questions;
  return { service, repo, q1: q1!, q2: q2! };
}

describe('EasyExplanationService', () => {
  it('読んで検証し（取り込み済みの問題の正答の記号と照らす）、合格したものだけを保存する', async () => {
    const { service, q1, q2 } = await setup();
    const wrongKey = q2.correctKey === 'a' ? 'b' : 'a';
    const text = fictionalEasyFileText([
      { questionId: q1.id, correctKey: q1.correctKey },
      { questionId: q2.id, correctKey: wrongKey },
      { questionId: 'GK05-0001', correctKey: 'c' },
    ]);
    const draft = await service.read({ name: 'E1.gke.json', text });
    expect(draft.report.problems.map((p) => [p.id, p.kind])).toEqual([[q2.id, 'correct-key-mismatch']]);
    expect(await service.save([draft])).toBe(2);
    const all = await service.findAll();
    expect([...all.keys()].sort()).toEqual([q1.id, 'GK05-0001']);
    expect(all.get(q1.id)!.importedAt).toEqual(NOW);
  });

  it('同じ問題は後に選んだファイルが勝ち、数は問題の数', async () => {
    const { service, q1 } = await setup();
    const first = await service.read({ name: 'a.gke.json', text: fictionalEasyFileText([{ questionId: q1.id, correctKey: q1.correctKey }]) });
    const secondId = '11111111-2222-4333-8444-555555555555';
    const second = await service.read({
      name: 'b.gke.json',
      text: fictionalEasyFileText([{ questionId: q1.id, correctKey: q1.correctKey }], { fileId: secondId }),
    });
    expect(await service.save([first, second])).toBe(1);
    expect((await service.findAll()).get(q1.id)!.fileId).toBe(secondId);
  });

  it('保存できないファイルがあれば何も保存しない。すべて消せる', async () => {
    const { service, q1 } = await setup();
    const ok = await service.read({ name: 'a.gke.json', text: fictionalEasyFileText([{ questionId: q1.id, correctKey: q1.correctKey }]) });
    const broken = await service.read({ name: 'b.gke.json', text: '{' });
    await expect(service.save([ok, broken])).rejects.toThrow();
    expect((await service.findAll()).size).toBe(0);
    await service.save([ok]);
    await service.deleteAll();
    expect((await service.findAll()).size).toBe(0);
  });
});
