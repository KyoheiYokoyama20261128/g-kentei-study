/** 答えた後の肢の印（色だけでなく記号と文字でも。design.md 5.4） */
export type ChoiceMark = 'none' | 'correct' | 'chosen-wrong';

interface Props {
  /** 表示の記号（シャッフルした後のア〜エ） */
  label: string;
  text: string;
  mark: ChoiceMark;
  /** 答えた後に添える教材の記号（「教材ではイ」。並べ替えていなければ null） */
  sourceLabel: string | null;
  answered: boolean;
  disabled: boolean;
  onChoose: () => void;
  /**
   * 模試（採点しない）で選んでいる肢なら true（✓ と「選んだ答え」で示し、aria-pressed を付ける）。
   * 演習では渡さない（押したらすぐ採点する）
   */
  selected?: boolean;
}

const MARK_TEXT: Readonly<Record<Exclude<ChoiceMark, 'none'>, { symbol: string; text: string }>> = {
  correct: { symbol: '○', text: '正解' },
  'chosen-wrong': { symbol: '✗', text: 'あなたの回答' },
};

const SELECTED = { symbol: '✓', text: '選んだ答え' };

/**
 * 選択肢の行（行全体がボタン。高さ 56pt 以上。design.md 5.4）。
 * 答えた後は押せなくし（答えは変えられない）、正解・選んだ不正解の肢に記号と文字を付ける
 */
export function ChoiceButton({ label, text, mark, sourceLabel, answered, disabled, onChoose, selected }: Props) {
  const badge = mark === 'none' ? (selected === true ? SELECTED : null) : MARK_TEXT[mark];
  return (
    <button
      type="button"
      className={`choice choice--${mark}${answered ? ' choice--answered' : ''}${selected === true ? ' choice--selected' : ''}`}
      onClick={onChoose}
      disabled={disabled || answered}
      aria-pressed={selected}
    >
      <span className="choice__label">{label}</span>
      <span className="choice__body">
        {badge !== null && (
          <span className="choice__badge">
            <span aria-hidden="true">{badge.symbol} </span>
            {badge.text}
          </span>
        )}
        <span className="choice__text">{text}</span>
        {answered && sourceLabel !== null && <span className="choice__source">{sourceLabel}</span>}
      </span>
    </button>
  );
}
