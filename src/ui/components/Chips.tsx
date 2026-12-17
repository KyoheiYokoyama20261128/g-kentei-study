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
