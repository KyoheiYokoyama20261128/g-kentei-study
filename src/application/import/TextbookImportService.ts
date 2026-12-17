import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import type { Clock } from '../../domain/shared/Clock';
import { ValidationError } from '../../domain/shared/errors';
import { duplicateSubjects, textbookFromReport } from '../../domain/textbook/importPlan';
import { parseTextbook, type ParsedTextbook } from '../../domain/textbook/TextbookParser';
import { validateTextbook, type TextbookReport } from '../../domain/textbook/TextbookValidator';
import type { SerialExecutor } from '../SerialExecutor';
import type { PdfReader, ReadProgress } from './PdfReader';

/** 選んだファイル（中身はこの端末の中だけで読む） */
export interface ImportFile {
  readonly name: string;
  readonly data: ArrayBuffer;
}

/** 1冊を読んで解析・検証した結果（保存の前。design.md 2.8） */
export interface ImportDraft {
  readonly fileName: string;
  readonly parsed: ParsedTextbook;
  /** 科目が決まるまで null（見出し・ファイル名から分からなかった。画面で選ぶ） */
  readonly report: TextbookReport | null;
}

/** 教材の取り込み（読む → 解析・検証 → 冊ごとに保存。design.md 2.8・4.1） */
export class TextbookImportService {
  constructor(
    private readonly reader: PdfReader,
    private readonly questions: QuestionRepository,
    private readonly clock: Clock,
    private readonly serial: SerialExecutor,
  ) {}

  /**
   * 1冊を読んで解析・検証する（保存はしない）。開けなければ FileReadError、pdf.js を読み込めなければ PdfLibraryLoadError、
   * 中止したら signal.reason
   */
  async read(file: ImportFile, onProgress?: ReadProgress, signal?: AbortSignal): Promise<ImportDraft> {
    const pages = await this.reader.readPages(file.data, onProgress, signal);
    const parsed = parseTextbook(pages, { fileName: file.name });
    return { fileName: file.name, parsed, report: parsed.subject === null ? null : validateTextbook(parsed, parsed.subject) };
  }

  /** 科目を選び直す（見つからなかった・違っていたとき）。選んだ科目で検証し直す */
  withSubject(draft: ImportDraft, subject: SubjectCode): ImportDraft {
    return { ...draft, report: validateTextbook(draft.parsed, subject) };
  }

  /**
   * 合格した問題を冊ごとに保存する（1冊ずつ1つのトランザクション。同じ ID は置き換え、ほかは残す。学習記録には触らない）。
   * 科目が決まっていない冊・保存できる問題が無い冊・同じ科目の冊が2つあれば、何も保存せずに ValidationError
   */
  save(drafts: readonly ImportDraft[]): Promise<{ textbooks: number; questions: number }> {
    return this.serial.run(async () => {
      const reports = drafts.map((draft) => {
        if (draft.report === null) throw new ValidationError('subject', '科目が決まっていない冊があります');
        if (!draft.report.canSave()) throw new ValidationError('questions', '保存できる問題が無い冊があります');
        return draft.report;
      });
      const duplicated = duplicateSubjects(reports.map((r) => r.subject));
      if (duplicated.length > 0) throw new ValidationError('subject', `同じ科目の冊が2つあります（${duplicated.join('・')}）`);

      const importedAt = this.clock.now();
      let saved = 0;
      for (const [i, report] of reports.entries()) {
        const textbook = textbookFromReport(report, drafts[i]!.fileName, importedAt);
        await this.questions.saveTextbook(textbook, report.questions);
        saved += report.questions.length;
      }
      return { textbooks: reports.length, questions: saved };
    });
  }

  listTextbooks(): Promise<Textbook[]> {
    return this.questions.listTextbooks();
  }

  /** 問題・冊の情報が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    return this.questions.subscribe(listener);
  }

  /** その科目の問題を消す（学習記録は残り、取り込み直せばまた結びつく。design.md 4.6） */
  deleteTextbook(subject: SubjectCode): Promise<void> {
    return this.serial.run(() => this.questions.deleteTextbook(subject));
  }
}
