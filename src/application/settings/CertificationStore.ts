import type { CertificationCode } from '../../domain/question/Certification';

/** 最後に選んだ資格（端末ごと。次に開いたときもその資格から始める。design.md 3.5。PR 35） */
export interface CertificationStore {
  get(): CertificationCode;
  /** 保存できなくても例外にしない（この起動の間は画面が選んだ資格を持つ） */
  set(certification: CertificationCode): void;
}
