import { describe, expect, it } from 'vitest';
import { UserFacingError } from '../../application/errors';
import { FileReadError, PdfLibraryLoadError } from '../../application/import/importErrors';
import { DomainError, NewerDataVersionError, StorageUnavailableError, ValidationError } from '../../domain/shared/errors';
import {
  errorMessage,
  NEWER_DATA_VERSION_MESSAGE,
  STORAGE_UNAVAILABLE_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE,
  validationErrorOf,
} from './errorMessage';

describe('errorMessage', () => {
  it('ドメインのエラーは message をそのまま使う', () => {
    expect(errorMessage(new ValidationError('subject', '科目が決まっていない冊があります'))).toBe('科目が決まっていない冊があります');
    expect(errorMessage(new DomainError('終わった演習です'))).toBe('終わった演習です');
  });

  it('UserFacingError（PDF を開けない・pdf.js を読み込めない）は message をそのまま使う', () => {
    expect(errorMessage(new FileReadError())).toBe('PDF を開けませんでした（パスワード付きの PDF は読めません）');
    expect(errorMessage(new PdfLibraryLoadError())).toMatch(/^PDF を読む部品を読み込めませんでした/);
    expect(errorMessage(new UserFacingError('任意の文言'))).toBe('任意の文言');
  });

  it('新しいバージョンのデータ・保存領域が使えないときは決まった文言（英語の内部メッセージは出さない）', () => {
    expect(errorMessage(new NewerDataVersionError('保存データがこのアプリより新しい形式です'))).toBe(NEWER_DATA_VERSION_MESSAGE);
    expect(errorMessage(new StorageUnavailableError('IndexedDB を開けません'))).toBe(STORAGE_UNAVAILABLE_MESSAGE);
  });

  it('想定外のエラーは共通の文言', () => {
    expect(errorMessage(new Error('QuotaExceededError'))).toBe(UNEXPECTED_ERROR_MESSAGE);
    expect(errorMessage('boom')).toBe(UNEXPECTED_ERROR_MESSAGE);
  });
});

describe('validationErrorOf', () => {
  it('ValidationError なら項目と文言を返す', () => {
    expect(validationErrorOf(new ValidationError('subject', '科目が決まっていない冊があります'))).toEqual({
      field: 'subject',
      message: '科目が決まっていない冊があります',
    });
  });

  it('それ以外は null', () => {
    expect(validationErrorOf(new DomainError('x'))).toBeNull();
    expect(validationErrorOf(new Error('x'))).toBeNull();
  });
});
