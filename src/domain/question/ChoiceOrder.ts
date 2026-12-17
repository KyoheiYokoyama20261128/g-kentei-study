import { ValidationError } from '../shared/errors';
import { shuffle, type Random } from '../shared/Random';
import { CHOICE_KEYS, CHOICE_LABELS, isChoiceKey, type ChoiceKey, type ChoiceLabel } from './ChoiceKey';

/**
 * 1問の選択肢の表示の順と、表示の記号（ア〜エを表示の順に振り直したもの。design.md 2.2）。
 * 記録は常に教材の記号（ChoiceKey）で行い、表示の順はこれが持つ。演習を始めたときに決めて保存する（再開しても同じ順）
 */
export class ChoiceOrder {
  private constructor(
    /** 表示の順に並べた教材の記号 */
    readonly keys: readonly ChoiceKey[],
  ) {}

  /** 教材の順（a, b, c, d） */
  static identity(): ChoiceOrder {
    return new ChoiceOrder(Object.freeze([...CHOICE_KEYS]));
  }

  /** 並べ替えた順 */
  static shuffled(random: Random): ChoiceOrder {
    return new ChoiceOrder(Object.freeze(shuffle(CHOICE_KEYS, random)));
  }

  /** 保存形式（"cabd"）から。4つの記号がちょうど1回ずつでなければ ValidationError */
  static parse(text: string): ChoiceOrder {
    const keys = [...text];
    const valid =
      keys.length === CHOICE_KEYS.length && keys.every((k) => isChoiceKey(k)) && new Set(keys).size === CHOICE_KEYS.length;
    if (!valid) throw new ValidationError('choiceOrder', `選択肢の順の形が違います（${text}）`);
    return new ChoiceOrder(Object.freeze(keys as ChoiceKey[]));
  }

  /** 表示の記号（表示の順に振り直したア〜エ） */
  labelOf(key: ChoiceKey): ChoiceLabel {
    return CHOICE_LABELS[this.keys.indexOf(key)] as ChoiceLabel;
  }

  /** 表示の位置（0〜3）→ 教材の記号 */
  keyAt(index: number): ChoiceKey {
    const key = this.keys[index];
    if (key === undefined) throw new ValidationError('index', `選択肢の位置は 0〜3 です（${index}）`);
    return key;
  }

  /** 並べ替えていないか（教材の記号を併記するかの判断に使う。design.md 8.2 Q4） */
  isIdentity(): boolean {
    return this.keys.every((key, i) => key === CHOICE_KEYS[i]);
  }

  toString(): string {
    return this.keys.join('');
  }
}
