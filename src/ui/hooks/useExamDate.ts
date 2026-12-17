import { useSyncExternalStore } from 'react';
import type { LocalDate } from '../../domain/shared/LocalDate';
import { useServices } from '../ServiceContext';

/** 設定の試験日（未設定は null。変わったら描き直す） */
export function useExamDate(): LocalDate | null {
  const { settings } = useServices();
  return useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().examDate,
  );
}
