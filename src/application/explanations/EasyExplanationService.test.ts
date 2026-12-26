import { describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../domain/shared/errors';
import { InMemoryEasyExplanationRepository } from '../../infrastructure/repository/InMemoryEasyExplanationRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { FixedClock } from '../../testing/fakes';
import { fictionalEasyFileText } from '../../testing/fictionalEasyExplanations';
import { SeededRandom } from '../../testing/SeededRandom';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { SerialExecutor } from '../SerialExecutor';
import { EasyExplanationService } from './EasyExplanationService';

const NOW = new Date('2026-12-20T03:00:00.000Z');

async function setup() {
  const questions = new InMemoryQuestionRepository();
  const book = fictionalBook('GK01', [1, 2]);
  await questions.saveTextbook(book.textbook, book.questions);
  const repo = new InMemoryEasyExplanationRepository();
  const service = new EasyExplanationService(repo, questions, new FixedClock(NOW), new SerialExecutor(), new SeededRandom());
  const [q1, q2] = book.questions;
  return { service, repo, questions, q1: q1!, q2: q2! };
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

  it('用語カード: いまある問題の用語だけを科目で絞って束にする。問題・やさしい解説が変わると知らせる（PR 34）', async () => {
    const { service, questions, q1, q2 } = await setup();
    const listener = vi.fn();
    const unsubscribe = service.subscribeTerms(listener);
    const items = [q1, q2].map((q) => ({ questionId: q.id, correctKey: q.correctKey }));
    await service.save([await service.read({ name: 'a.gke.json', text: fictionalEasyFileText([...items, { questionId: 'GK05-0001', correctKey: 'c' }]) })]);
    expect(listener).toHaveBeenCalledTimes(1);
    const cards = await service.termCards();
    expect(cards.map((c) => c.term)).toEqual([`架空の用語${q1.id}`, `架空の用語${q2.id}`]);
    expect(service.startTermDeck(cards, 'GK01').roundCount).toBe(2);
    expect(() => service.startTermDeck(cards, 'GK02')).toThrow(ValidationError);
    await questions.deleteTextbook('GK01');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(await service.termCards()).toEqual([]);
    unsubscribe();
    await service.deleteAll();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('資格の違うやさしい解説（PR 35）', () => {
  it('選んでいる資格と違う資格の問題のファイルは保存できない', async () => {
    const service = new EasyExplanationService(
      new InMemoryEasyExplanationRepository(), new InMemoryQuestionRepository(), new FixedClock(NOW), new SerialExecutor(), new SeededRandom(), 'sg',
    );
    const other = await service.read({ name: 'E1.gke.json', text: fictionalEasyFileText([{ questionId: 'GK01-0001', correctKey: 'a' }]) });
    expect(other.report.canSave()).toBe(false);
    await expect(service.save([other])).rejects.toThrow();
    const own = await service.read({ name: 'S1.gke.json', text: fictionalEasyFileText([{ questionId: 'S1-0001', correctKey: 'a' }]) });
    expect(await service.save([own])).toBe(1);
  });
});
