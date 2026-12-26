import { TERM_ROUND_SIZE } from '../../config/terms';
import type { CertificationCode } from '../../domain/question/Certification';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import type { EasyExplanation } from '../../domain/question/EasyExplanation';
import { readEasyExplanationFile, type EasyExplanationFileReport } from '../../domain/question/easyExplanationFile';
import type { EasyExplanationRepository } from '../../domain/question/EasyExplanationRepository';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { TermDeck, termCards, termCardsOf, type TermCard } from '../../domain/question/TermDeck';
import type { Clock } from '../../domain/shared/Clock';
import { ValidationError } from '../../domain/shared/errors';
import type { Random } from '../../domain/shared/Random';
import type { SerialExecutor } from '../SerialExecutor';

/** やさしい解説ファイル（`.gke.json`）を読んで検証した結果（保存の前。design.md 4.9） */
export interface EasyExplanationDraft {
  readonly fileName: string;
  readonly report: EasyExplanationFileReport;
}

/**
 * やさしい解説（design.md 4.9）: ファイルの検証・保存・表示用の一覧・すべて消す。
 * 中身はこの端末の中だけで読み、外には送らない
 */
export class EasyExplanationService {
  constructor(
    private readonly explanations: EasyExplanationRepository,
    private readonly questions: QuestionRepository,
    private readonly clock: Clock,
    private readonly serial: SerialExecutor,
    private readonly random: Random,
    /** いま選んでいる資格（違う資格の問題のやさしい解説は取り込まない。PR 35） */
    private readonly certification: CertificationCode = 'g-kentei',
  ) {}

  /** ファイルを検証する（保存はしない）。取り込み済みの問題と正答の記号が違うものは不合格にする */
  async read(file: { readonly name: string; readonly text: string }): Promise<EasyExplanationDraft> {
    const correctKeys = new Map<string, ChoiceKey>((await this.questions.findAll()).map((q) => [q.id, q.correctKey]));
    return { fileName: file.name, report: readEasyExplanationFile(file.text, this.clock.now(), correctKeys, this.certification) };
  }

  /**
   * 合格したやさしい解説を保存する（問題 ID ごとに置き換え。後に選んだファイルが勝つ）。保存した数を返す。
   * 保存できないファイルがあれば、何も保存せずに ValidationError
   */
  save(drafts: readonly EasyExplanationDraft[]): Promise<number> {
    return this.serial.run(async () => {
      for (const draft of drafts) {
        if (!draft.report.canSave()) throw new ValidationError('explanations', '保存できないやさしい解説ファイルがあります');
      }
      const latest = new Map<QuestionId, EasyExplanation>();
      for (const draft of drafts) for (const e of draft.report.explanations) latest.set(e.questionId, e);
      if (latest.size === 0) return 0;
      await this.explanations.saveAll([...latest.values()]);
      return latest.size;
    });
  }

  /** すべて（問題 ID → やさしい解説）。出すかどうかは easyExplanationFor（正答の記号が同じか）で決める */
  findAll(): Promise<Map<QuestionId, EasyExplanation>> {
    return this.explanations.findAll();
  }

  /** 用語カード（いまある問題のやさしい解説の用語。同じ用語は1枚。PR 34） */
  async termCards(): Promise<TermCard[]> {
    const [questions, explanations] = await Promise.all([this.questions.findAll(), this.explanations.findAll()]);
    return termCards(questions, explanations);
  }

  /** 用語カードの束を作る（科目で絞る。null ならすべて）。保存はしない。用語が無ければ ValidationError */
  startTermDeck(cards: readonly TermCard[], subject: SubjectCode | null): TermDeck {
    return TermDeck.start(termCardsOf(cards, subject), TERM_ROUND_SIZE, this.random);
  }

  /** すべて消す（教材の問題・学習記録には触らない） */
  deleteAll(): Promise<void> {
    return this.serial.run(() => this.explanations.deleteAll());
  }

  subscribe(listener: () => void): () => void {
    return this.explanations.subscribe(listener);
  }

  /** 用語カードが変わり得るとき（やさしい解説・問題の変更）に知らせる */
  subscribeTerms(listener: () => void): () => void {
    const unsubscribes = [this.explanations.subscribe(listener), this.questions.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }
}
