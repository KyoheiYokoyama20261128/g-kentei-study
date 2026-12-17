import { isRecord } from '../serialization/fieldReaders';

const UNKNOWN = '（ID 不明）';

/**
 * 壊れた回答・セッションのレコードのログに出す名前（UUID などの短い ID ならそのまま、それ以外は出さない）。
 * answers・sessions は教材の文を持たないが、壊れたレコードの中身は出さない（CLAUDE.md）
 */
export function recordLabel(raw: unknown): string {
  const id = isRecord(raw) ? raw.id : undefined;
  return typeof id === 'string' && /^[\w-]{1,64}$/.test(id) ? id : UNKNOWN;
}
