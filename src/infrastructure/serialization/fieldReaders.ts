import { ValidationError } from '../../domain/shared/errors';
import { CorruptDataError } from './errors';

/**
 * 未検証の値（IndexedDB のレコード・localStorage・バックアップ）から値を取り出す補助関数（mochimono-check から）。
 * 形式が違えば CorruptDataError（path はエラーメッセージ用。**値そのもの（教材の文）は入れない**）。
 * 年月日（parseLocalDateOrNull）は LocalDate と一緒に、試験日の PR（design.md 7章 #12）で足す
 */

// ISO 8601（タイムゾーン必須）。保存時は toISOString() の UTC 形式で書く
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function requireString(obj: Record<string, unknown>, key: string, path: string): string {
  const value = obj[key];
  if (typeof value !== 'string') throw new CorruptDataError(`${path}.${key} が文字列ではありません`);
  return value;
}

export function requireNumber(obj: Record<string, unknown>, key: string, path: string): number {
  const value = obj[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new CorruptDataError(`${path}.${key} が数値ではありません`);
  }
  return value;
}

export function parseDate(obj: Record<string, unknown>, key: string, path: string): Date {
  const value = requireString(obj, key, path);
  const date = new Date(value);
  if (!ISO_DATE_TIME.test(value) || Number.isNaN(date.getTime())) {
    throw new CorruptDataError(`${path}.${key} が日時（ISO 8601）ではありません`);
  }
  return date;
}

/** キーは必須で、値は null か日時 */
export function parseDateOrNull(obj: Record<string, unknown>, key: string, path: string): Date | null {
  if (!(key in obj)) throw new CorruptDataError(`${path}.${key} がありません`);
  return obj[key] === null ? null : parseDate(obj, key, path);
}

/** キーは必須で、値は null か文字列 */
export function requireStringOrNull(obj: Record<string, unknown>, key: string, path: string): string | null {
  if (!(key in obj)) throw new CorruptDataError(`${path}.${key} がありません`);
  return obj[key] === null ? null : requireString(obj, key, path);
}

/** キーは必須で、値は null か数値の配列（範囲などの検証はドメインで行う） */
export function requireNumberArrayOrNull(obj: Record<string, unknown>, key: string, path: string): number[] | null {
  if (!(key in obj)) throw new CorruptDataError(`${path}.${key} がありません`);
  const value = obj[key];
  if (value === null) return null;
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'number' && Number.isFinite(v))) {
    throw new CorruptDataError(`${path}.${key} が数値の配列ではありません`);
  }
  return [...(value as number[])];
}

export function requireBoolean(obj: Record<string, unknown>, key: string, path: string): boolean {
  const value = obj[key];
  if (typeof value !== 'boolean') throw new CorruptDataError(`${path}.${key} が真偽値ではありません`);
  return value;
}

/** キーは必須で、値は null か数値 */
export function requireNumberOrNull(obj: Record<string, unknown>, key: string, path: string): number | null {
  if (!(key in obj)) throw new CorruptDataError(`${path}.${key} がありません`);
  return obj[key] === null ? null : requireNumber(obj, key, path);
}

export function requireArray(obj: Record<string, unknown>, key: string, path: string): unknown[] {
  const value = obj[key];
  if (!Array.isArray(value)) throw new CorruptDataError(`${path}.${key} が配列ではありません`);
  return [...(value as unknown[])];
}

export function requireStringArray(obj: Record<string, unknown>, key: string, path: string): string[] {
  const value = requireArray(obj, key, path);
  if (!value.every((v) => typeof v === 'string')) throw new CorruptDataError(`${path}.${key} が文字列の配列ではありません`);
  return value as string[];
}

/**
 * ドメインの確かめ（ValidationError）で弾かれたら、項目の名前だけの CorruptDataError にする
 * （ドメインの文言・値（教材の文）をエラーに入れない）
 */
export function asCorrupt<T>(path: string, create: () => T): T {
  try {
    return create();
  } catch (e) {
    if (e instanceof ValidationError) throw new CorruptDataError(`${path}.${e.field} が不正です`);
    throw e;
  }
}
