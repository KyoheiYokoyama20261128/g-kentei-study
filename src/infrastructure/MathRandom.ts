import type { Random } from '../domain/shared/Random';

/** 本番の乱数（Math.random） */
export class MathRandom implements Random {
  next(): number {
    return Math.random();
  }
}
