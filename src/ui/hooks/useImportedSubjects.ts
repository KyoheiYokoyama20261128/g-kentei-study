import type { ImportedSubject } from '../../domain/question/ImportedSubject';
import { useServices } from '../ServiceContext';
import { useLoad } from './useLoad';

/** 解ける問題のある科目（ホームの科目のカード・出題条件。取り込み・削除のたびに読み直す） */
export function useImportedSubjects() {
  const { textbookImport } = useServices();
  return useLoad<ImportedSubject[]>(
    () => textbookImport.importedSubjects(),
    (listener) => textbookImport.subscribe(listener),
    [textbookImport],
  );
}
