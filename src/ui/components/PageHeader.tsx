import type { ReactNode } from 'react';
import { useGoBack } from '../navigation';
import { BackIcon } from './icons';

/** 戻るボタン。親画面のパス（履歴を戻る・親に置き換える）か、onBack で画面の中の前の手順に戻る */
export type PageHeaderBack = { parent: string; label: string } | { onBack: () => void; label: string };

interface Props {
  title: string;
  /** 戻り先とボタンの文言。省略時は戻るボタンなし */
  back?: PageHeaderBack;
  /** 左上の操作（戻るボタンの無い画面だけ） */
  leading?: ReactNode;
  /** 右上の操作（設定ボタンなど） */
  action?: ReactNode;
}

/** 画面上部のヘッダー（ステータスバーの下に入り込まないよう safe-area を考慮） */
export function PageHeader({ title, back, leading, action }: Props) {
  return (
    <header className="page-header">
      <div className="page-header__side">
        {back ? 'parent' in back ? <RouterBackButton {...back} /> : <BackButton {...back} /> : leading}
      </div>
      <h1 className="page-header__title">{title}</h1>
      <div className="page-header__side page-header__side--end">{action}</div>
    </header>
  );
}

function RouterBackButton({ parent, label }: { parent: string; label: string }) {
  const goBack = useGoBack(parent);
  return <BackButton onBack={goBack} label={label} />;
}

function BackButton({ onBack, label }: { onBack: () => void; label: string }) {
  return (
    <button type="button" className="header-button" onClick={onBack}>
      <BackIcon />
      <span>{label}</span>
    </button>
  );
}
