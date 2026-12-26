import { useId } from 'react';
import { CERTIFICATIONS } from '../../config/certifications';
import { CERTIFICATION_CODES } from '../../domain/question/Certification';
import { useServices } from '../ServiceContext';
import { Modal } from './Modal';

/**
 * D3 資格の切り替え（ホームの左上の［資格］から。design.md 5.3 S1。PR 35）。選ぶとすぐに切り替わり、ホームがその資格のものになる。
 * いまの資格は色だけでなく「✓ いまの資格」の文字でも示す
 */
export function CertificationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { certification, switchCertification } = useServices();
  const titleId = useId();
  return (
    <Modal open={open} onClose={onClose} variant="sheet" labelledBy={titleId}>
      <h2 id={titleId} className="modal__title">
        資格を切り替える
      </h2>
      <p className="certification__note">問題・学習の記録・試験日は、資格ごとに分けて残ります。</p>
      <ul className="certification__list">
        {CERTIFICATION_CODES.map((code) => {
          const current = code === certification;
          return (
            <li key={code}>
              <button
                type="button"
                className={`certification__option${current ? ' certification__option--current' : ''}`}
                aria-current={current ? 'true' : undefined}
                onClick={() => (current ? onClose() : switchCertification(code))}
              >
                <span>{CERTIFICATIONS[code].name}</span>
                {current && (
                  <span className="certification__mark">
                    <span aria-hidden="true">✓ </span>いまの資格
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="modal__actions">
        <button type="button" className="button button--secondary" onClick={onClose}>
          閉じる
        </button>
      </div>
    </Modal>
  );
}
