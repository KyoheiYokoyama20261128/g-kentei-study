import { UserFacingError } from '../../application/errors';
import { DomainError, NewerDataVersionError, StorageUnavailableError } from '../../domain/shared/errors';

/** 想定外のエラー（保存領域がいっぱい・壊れているなど）のときの文言 */
export const UNEXPECTED_ERROR_MESSAGE = 'うまくいきませんでした。もう一度お試しください';

/** 保存データがこのアプリより新しい形式のとき（design.md 3.4） */
export const NEWER_DATA_VERSION_MESSAGE = '新しいバージョンのデータです。再読み込みしてください';

/** 保存領域（IndexedDB）が使えないとき（design.md 5.5） */
export const STORAGE_UNAVAILABLE_MESSAGE = 'この端末に保存できません';

/**
 * エラーを画面に出す日本語の文言にする（mochimono-check から。このアプリのエラーの型にした。design.md 6.2）。
 * UserFacingError・ドメインのエラーは message をそのまま使う（どちらも教材の文を入れない決まり。CLAUDE.md）
 */
export function errorMessage(error: unknown): string {
  if (error instanceof UserFacingError || error instanceof DomainError) return error.message;
  if (error instanceof NewerDataVersionError) return NEWER_DATA_VERSION_MESSAGE;
  if (error instanceof StorageUnavailableError) return STORAGE_UNAVAILABLE_MESSAGE;
  return UNEXPECTED_ERROR_MESSAGE;
}

/** 入力欄の横に出すエラー（ValidationError）なら { field, message }、それ以外は null */
export function validationErrorOf(error: unknown): { field: string; message: string } | null {
  return error instanceof DomainError && 'field' in error && typeof error.field === 'string'
    ? { field: error.field, message: error.message }
    : null;
}
