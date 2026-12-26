import type { CertificationStore } from '../../application/settings/CertificationStore';
import { DEFAULT_CERTIFICATION, isCertificationCode, type CertificationCode } from '../../domain/question/Certification';
import { storageKeys } from '../storageKeys';
import type { SettingsStorageLike } from './LocalSettingsStore';

/**
 * 最後に選んだ資格を localStorage に持つ（design.md 3.5。PR 35）。無い・読めない・知らない値なら G検定。
 * ほかのタブで切り替えても、開いている画面は変えない（次に開いたときに使う）
 */
export class LocalCertificationStore implements CertificationStore {
  constructor(
    private readonly storage: SettingsStorageLike | null,
    private readonly logger: Pick<Console, 'warn'> = console,
  ) {}

  get(): CertificationCode {
    try {
      const value = this.storage?.getItem(storageKeys.certification);
      return isCertificationCode(value) ? value : DEFAULT_CERTIFICATION;
    } catch (e) {
      this.logger.warn('選んだ資格を読めませんでした（G検定で始めます）', e instanceof Error ? e.message : '');
      return DEFAULT_CERTIFICATION;
    }
  }

  set(certification: CertificationCode): void {
    try {
      this.storage?.setItem(storageKeys.certification, certification);
    } catch (e) {
      this.logger.warn('選んだ資格を保存できませんでした', e instanceof Error ? e.message : '');
    }
  }
}
