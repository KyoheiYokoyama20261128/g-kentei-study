import { DEFAULT_SETTINGS, FONT_SIZES, type FontSize, type Settings, type SettingsStore } from '../../application/settings/SettingsStore';
import type { Clock } from '../../domain/shared/Clock';
import { LocalDate } from '../../domain/shared/LocalDate';
import { criteriaFromRaw, criteriaToRecord, type QuizCriteriaRecord } from '../serialization/QuizSessionMapper';
import { isRecord } from '../serialization/fieldReaders';
import { storageKeys } from '../storageKeys';

/** 設定の保存形式の版（形を変えるときは上げて、読み込みに移行を足す。キーの v1 はそのまま。design.md 3.5） */
export const SETTINGS_SCHEMA_VERSION = 1;

/** localStorage `g-kentei-study:settings:v1` の中身（design.md 3.5） */
export interface SettingsRecord {
  readonly schemaVersion: number;
  readonly shuffleChoices: boolean;
  readonly fontSize: string;
  /** "YYYY-MM-DD"（端末ローカルの年月日）か null。PR 11 までの版で保存したものには無い（無ければ null として読む） */
  readonly examDate: string | null;
  readonly lastCriteria: QuizCriteriaRecord | null;
  /** 最後にバックアップを書き出した日時（UTC の ISO 8601）か null。PR 17 までの版で保存したものには無い（無ければ null として読む） */
  readonly lastBackupAt: string | null;
  readonly updatedAt: string;
}

export type SettingsStorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** 別のタブでの変更（storage イベント）を受け取る口（ブラウザでは window） */
export type StorageEventTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

export interface LocalSettingsStoreOptions {
  readonly events?: StorageEventTarget;
  readonly logger?: Pick<Console, 'warn'>;
  /** localStorage のキー（既定は `g-kentei-study:settings:v1`。ほかの資格の設定は別のキー。PR 35） */
  readonly key?: string;
}

const isFontSize = (value: unknown): value is FontSize => typeof value === 'string' && (FONT_SIZES as readonly string[]).includes(value);

/** 保存した試験日（"YYYY-MM-DD"）を読む。形式が違う・無い日付なら null（バックアップの読み込みでも使う） */
export function examDateFromRaw(value: unknown): LocalDate | null {
  if (typeof value !== 'string') return null;
  try {
    return LocalDate.parse(value);
  } catch {
    return null;
  }
}

/**
 * 設定を localStorage に JSON で保存する（design.md 3.5）。
 * - 無い・読めない・壊れている項目は既定値で動く（警告だけ。ほかの項目は使う）
 * - 書けないときは警告だけにし、この起動の間は選んだ値を使う（mochimono-check の効果音の設定と同じ）
 * - アプリより新しい形式（schemaVersion が大きい）なら既定値で動き、上書きしない（新しい版の設定を消さない）
 */
export class LocalSettingsStore implements SettingsStore {
  private cached: Settings | undefined;
  /** 保存してある設定がアプリより新しい形式なら false（読むだけ） */
  private writable = true;
  private readonly listeners = new Set<() => void>();
  private readonly logger: Pick<Console, 'warn'>;
  private readonly events: StorageEventTarget | undefined;
  private readonly key: string;

  constructor(
    private readonly storage: SettingsStorageLike | null,
    private readonly clock: Clock,
    options: LocalSettingsStoreOptions = {},
  ) {
    this.logger = options.logger ?? console;
    this.events = options.events;
    this.key = options.key ?? storageKeys.settings;
  }

  get(): Settings {
    this.cached ??= this.read();
    return this.cached;
  }

  update(changes: Partial<Settings>): void {
    const next = Object.freeze({ ...this.get(), ...changes });
    this.cached = next;
    this.write(next);
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    if (this.listeners.size === 0) this.events?.addEventListener('storage', this.onStorage);
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.events?.removeEventListener('storage', this.onStorage);
    };
  }

  private readonly onStorage = (event: Event): void => {
    const key = (event as StorageEvent).key;
    // key が null は別のタブでの localStorage の全消去（このアプリは使わないが、読み直す）
    if (key !== null && key !== this.key) return;
    this.cached = undefined;
    this.emit();
  };

  private read(): Settings {
    let text: string | null;
    try {
      text = this.storage?.getItem(this.key) ?? null;
    } catch (e) {
      this.logger.warn('設定を読めませんでした（既定値で動きます）', e instanceof Error ? e.message : '');
      return DEFAULT_SETTINGS;
    }
    if (text === null) return DEFAULT_SETTINGS;

    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      raw = null;
    }
    if (!isRecord(raw) || typeof raw.schemaVersion !== 'number') {
      this.logger.warn('設定の形式が不正です（既定値で動きます）');
      return DEFAULT_SETTINGS;
    }
    if (raw.schemaVersion > SETTINGS_SCHEMA_VERSION) {
      this.writable = false;
      this.logger.warn(`設定がこのアプリより新しい形式です（schemaVersion: ${raw.schemaVersion}）。既定値で動き、上書きしません`);
      return DEFAULT_SETTINGS;
    }

    const broken: string[] = [];
    const shuffleChoices = typeof raw.shuffleChoices === 'boolean' ? raw.shuffleChoices : (broken.push('shuffleChoices'), DEFAULT_SETTINGS.shuffleChoices);
    const fontSize = isFontSize(raw.fontSize) ? raw.fontSize : (broken.push('fontSize'), DEFAULT_SETTINGS.fontSize);
    let examDate = DEFAULT_SETTINGS.examDate;
    if (raw.examDate !== null && raw.examDate !== undefined) {
      const parsed = examDateFromRaw(raw.examDate);
      if (parsed === null) broken.push('examDate');
      else examDate = parsed;
    }
    let lastCriteria = DEFAULT_SETTINGS.lastCriteria;
    if (raw.lastCriteria !== null && raw.lastCriteria !== undefined) {
      try {
        lastCriteria = criteriaFromRaw(raw.lastCriteria, 'settings.lastCriteria');
      } catch {
        broken.push('lastCriteria');
      }
    }
    let lastBackupAt = DEFAULT_SETTINGS.lastBackupAt;
    if (raw.lastBackupAt !== null && raw.lastBackupAt !== undefined) {
      const parsed = typeof raw.lastBackupAt === 'string' ? new Date(raw.lastBackupAt) : null;
      if (parsed === null || Number.isNaN(parsed.getTime())) broken.push('lastBackupAt');
      else lastBackupAt = parsed;
    }
    if (broken.length > 0) this.logger.warn(`設定の一部が不正です（既定値で動きます）: ${broken.join('・')}`);
    return Object.freeze({ shuffleChoices, fontSize, examDate, lastCriteria, lastBackupAt });
  }

  private write(settings: Settings): void {
    if (!this.writable) return;
    const record: SettingsRecord = {
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      shuffleChoices: settings.shuffleChoices,
      fontSize: settings.fontSize,
      examDate: settings.examDate?.toString() ?? null,
      lastCriteria: settings.lastCriteria === null ? null : criteriaToRecord(settings.lastCriteria),
      lastBackupAt: settings.lastBackupAt?.toISOString() ?? null,
      updatedAt: this.clock.now().toISOString(),
    };
    try {
      this.storage?.setItem(this.key, JSON.stringify(record));
    } catch (e) {
      this.logger.warn('設定を保存できませんでした（この起動の間は選んだ値を使います）', e instanceof Error ? e.message : '');
    }
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
