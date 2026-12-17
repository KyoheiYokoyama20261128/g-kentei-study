import { Fragment } from 'react';

export interface ChipOption<T> {
  readonly value: T;
  readonly label: string;
  /** 読み上げの名前（見た目の文字と変えたいとき） */
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
}

/**
 * 複数選べるチップ（押すたびに選ぶ・外す。aria-pressed のボタン）。出題条件（S2）の科目・難易度。
 * allLabel を渡すと、先頭に「選ばない＝すべて」のチップ（「全科目」）を出す。選んだチップは色だけでなく ✓ でも示す
 */
export function ToggleChips<T extends string>({
  legend,
  note,
  options,
  selected,
  onToggle,
  all,
}: {
  legend: string;
  /** 見出しの横の補足（「選ばなければすべて」） */
  note?: string;
  options: readonly ChipOption<T>[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  all?: { label: string; onSelect: () => void };
}) {
  return (
    <fieldset className="chip-field">
      <legend className="chip-field__legend">
        {legend}
        {note !== undefined && <span className="chip-field__note">{note}</span>}
      </legend>
      <div className="chip-field__chips">
        {all !== undefined && <Chip label={all.label} pressed={selected.length === 0} onClick={all.onSelect} />}
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            ariaLabel={option.ariaLabel}
            pressed={selected.includes(option.value)}
            disabled={option.disabled}
            onClick={() => onToggle(option.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}

function Chip({ label, ariaLabel, pressed, disabled, onClick }: { label: string; ariaLabel?: string; pressed: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
      <span className="chip__check" aria-hidden="true">
        ✓
      </span>
      {label}
    </button>
  );
}

/**
 * 1つを選ぶチップ（ラジオボタン）。出題条件（S2）の対象・順番・問題数、設定（S7）の文字の大きさ。
 * 値は options の並びの位置で区別する（null も選べるように）
 */
export function ChoiceChips<T>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  /** ラジオボタンの name（画面の中で重ならないもの） */
  name: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="chip-field">
      <legend className="chip-field__legend">{legend}</legend>
      <div className="chip-field__chips">
        {options.map((option, index) => (
          <label key={index} className="chip">
            <input
              type="radio"
              className="chip__input"
              name={name}
              value={String(index)}
              checked={Object.is(option.value, value)}
              disabled={option.disabled}
              aria-label={option.ariaLabel}
              onChange={() => onChange(option.value)}
            />
            <span className="chip__check" aria-hidden="true">
              ✓
            </span>
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * 画面の中の表示の切り替え（間違いノート・ブックマークの2つのタブ。S8）。幅いっぱいの2つ以上のボタンで、1つを選ぶ（ラジオボタン）。
 * 見出しは読み上げだけ
 */
export function SegmentedControl<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  /**
   * detail は名前の下に小さく出す（「8問」）。label を区切りの配列で渡すと、文字が大きいときに区切りでだけ折り返す
   * （「間違い」「ノート」。「間違いノー/ト」にしない）
   */
  options: readonly { value: T; label: string | readonly string[]; detail?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className="segmented__option">
          <input
            type="radio"
            className="chip__input"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {typeof option.label === 'string' ? (
            <span>{option.label}</span>
          ) : (
            // 区切りの間だけで折り返す（<wbr> は読み上げの名前を変えない。inline-block の区切りは名前に空白が入る）
            <span className="segmented__label">
              {option.label.map((part, i) => (
                <Fragment key={part}>
                  {i > 0 && <wbr />}
                  {part}
                </Fragment>
              ))}
            </span>
          )}
          {option.detail !== undefined && <span className="segmented__detail">{option.detail}</span>}
        </label>
      ))}
    </fieldset>
  );
}
