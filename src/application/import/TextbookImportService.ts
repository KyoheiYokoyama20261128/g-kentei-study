import type { CertificationCode } from '../../domain/question/Certification';
import type { ImportedPack } from '../../domain/question/ImportedPack';
import { importedSubjects, type ImportedSubject } from '../../domain/question/ImportedSubject';
import { duplicateCodes, packConflicts, packFromReport, readQuestionPack, type QuestionPackReport } from '../../domain/question/questionPack';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import type { Clock } from '../../domain/shared/Clock';
import { ValidationError } from '../../domain/shared/errors';
import { duplicateSubjects, textbookFromReport } from '../../domain/textbook/importPlan';
import { parseTextbook, type ParsedTextbook } from '../../domain/textbook/TextbookParser';
import { validateTextbook, type TextbookReport } from '../../domain/textbook/TextbookValidator';
import type { SerialExecutor } from '../SerialExecutor';
import { PdfNotSupportedError } from './importErrors';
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

/** 追加問題ファイル（`.gkq.json`）を読んで検証した結果（保存の前。design.md 4.8） */
export interface PackDraft {
  readonly fileName: string;
  readonly report: QuestionPackReport;
}

/** 保存した数（ホームの知らせ「2冊・1ファイル・310問を保存しました」） */
export interface ImportSaved {
  readonly textbooks: number;
  readonly packs: number;
  readonly questions: number;
}

/**
 * 教材の取り込み（読む → 解析・検証 → 冊ごとに保存。design.md 2.8・4.1）。
 * 追加問題ファイル（design.md 4.8）も同じ画面で選び、同じ保存で一緒に保存する
 */
export class TextbookImportService {
  constructor(
    private readonly reader: PdfReader,
    private readonly questions: QuestionRepository,
    private readonly clock: Clock,
    private readonly serial: SerialExecutor,
    /** いま選んでいる資格（PDF の冊は G検定だけ。違う資格の追加問題ファイルは断る。PR 35） */
    private readonly certification: CertificationCode = 'g-kentei',
  ) {}

  /**
   * 1冊を読んで解析・検証する（保存はしない）。開けなければ FileReadError、pdf.js を読み込めなければ PdfLibraryLoadError、
   * 中止したら signal.reason。PDF の冊の無い資格なら PdfNotSupportedError
   */
  async read(file: ImportFile, onProgress?: ReadProgress, signal?: AbortSignal): Promise<ImportDraft> {
    if (this.certification !== 'g-kentei') throw new PdfNotSupportedError();
    const pages = await this.reader.readPages(file.data, onProgress, signal);
    const parsed = parseTextbook(pages, { fileName: file.name });
    return { fileName: file.name, parsed, report: parsed.subject === null ? null : validateTextbook(parsed, parsed.subject) };
  }

  /** 科目を選び直す（見つからなかった・違っていたとき）。選んだ科目で検証し直す */
  withSubject(draft: ImportDraft, subject: SubjectCode): ImportDraft {
    return { ...draft, report: validateTextbook(draft.parsed, subject) };
  }

  /**
   * 追加問題ファイルを検証する（保存はしない。design.md 4.8）。取り込み済みのファイルと記号が重なれば、ファイルの問題点として出す。
   * 中身はこの端末の中だけで読む
   */
  async readPack(file: { readonly name: string; readonly text: string }): Promise<PackDraft> {
    return { fileName: file.name, report: readQuestionPack(file.text, await this.questions.listPacks(), this.certification) };
  }

  /**
   * 合格した問題を冊ごと・追加問題ファイルごとに保存する（1つずつ1つのトランザクション。学習記録には触らない）。
   * 冊は同じ ID の問題を置き換え、ほかは残す。追加問題ファイルはそのファイルの問題をすべて置き換える。
   * 科目が決まっていない冊・保存できる問題が無い冊やファイル・同じ科目の冊が2つ・同じ記号のファイルが2つ・
   * 取り込み済みのファイルと記号が重なるファイルがあれば、何も保存せずに ValidationError
   */
  save(drafts: readonly ImportDraft[], packs: readonly PackDraft[] = []): Promise<ImportSaved> {
    return this.serial.run(async () => {
      const reports = drafts.map((draft) => {
        if (draft.report === null) throw new ValidationError('subject', '科目が決まっていない冊があります');
        if (!draft.report.canSave()) throw new ValidationError('questions', '保存できる問題が無い冊があります');
        return draft.report;
      });
      const duplicated = duplicateSubjects(reports.map((r) => r.subject));
      if (duplicated.length > 0) throw new ValidationError('subject', `同じ科目の冊が2つあります（${duplicated.join('・')}）`);
      const importedAt = this.clock.now();
      const packsToSave = this.packsToSave(packs, await this.questions.listPacks(), importedAt);

      let saved = 0;
      for (const [i, report] of reports.entries()) {
        const textbook = textbookFromReport(report, drafts[i]!.fileName, importedAt);
        await this.questions.saveTextbook(textbook, report.questions);
        saved += report.questions.length;
      }
      for (const { pack, report } of packsToSave) {
        await this.questions.savePack(pack, report.questions);
        saved += report.questions.length;
      }
      return { textbooks: reports.length, packs: packsToSave.length, questions: saved };
    });
  }

  /** 保存する追加問題ファイル（保存の前に、選んだファイルどうし・取り込み済みのファイルとの重なりを確かめ直す） */
  private packsToSave(packs: readonly PackDraft[], stored: readonly ImportedPack[], importedAt: Date) {
    const reports = packs.map((draft) => {
      if (!draft.report.canSave()) throw new ValidationError('pack', '保存できない追加問題ファイルがあります');
      return draft.report;
    });
    const sameCode = duplicateCodes(reports.map((r) => r.code!));
    if (sameCode.length > 0) throw new ValidationError('pack', `同じ記号の追加問題ファイルが2つあります（${sameCode.join('・')}）`);
    if (duplicateCodes(reports.map((r) => r.packId!)).length > 0) throw new ValidationError('pack', '同じ追加問題ファイル（packId）が2つあります');
    for (const report of reports) {
      if (packConflicts(report.packId!, report.code!, stored).length > 0) {
        throw new ValidationError('code', `記号 ${report.code!} は取り込み済みのほかのファイルと重なります`);
      }
    }
    return reports.map((report) => ({ pack: packFromReport(report, importedAt), report }));
  }

  listTextbooks(): Promise<Textbook[]> {
    return this.questions.listTextbooks();
  }

  /** 解ける問題のある科目（科目の順。ホームの科目のカード・出題条件） */
  async importedSubjects(): Promise<ImportedSubject[]> {
    const [textbooks, questions] = await Promise.all([this.questions.listTextbooks(), this.questions.findAll()]);
    return importedSubjects(this.certification, textbooks, questions);
  }

  /** 問題・冊の情報が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    return this.questions.subscribe(listener);
  }

  /** その科目の問題を消す（学習記録は残り、取り込み直せばまた結びつく。design.md 4.6） */
  deleteTextbook(subject: SubjectCode): Promise<void> {
    return this.serial.run(() => this.questions.deleteTextbook(subject));
  }

  /** 取り込んだ追加問題ファイル（記号の数字の順） */
  listPacks(): Promise<ImportedPack[]> {
    return this.questions.listPacks();
  }

  /** その追加問題ファイルの問題と情報を消す（学習記録は残り、同じファイルを取り込み直せばまた結びつく。design.md 4.8） */
  deletePack(packId: string): Promise<void> {
    return this.serial.run(() => this.questions.deletePack(packId));
  }
}
