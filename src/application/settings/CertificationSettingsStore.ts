import type { Settings, SettingsStore } from './SettingsStore';

/** 資格ごとに持つ設定（試験日・前回の出題条件・バックアップの日時）。ほかはどの資格でも同じものを使う */
const OWN_KEYS = ['examDate', 'lastCriteria', 'lastBackupAt'] as const satisfies readonly (keyof Settings)[];
type OwnSettings = Pick<Settings, (typeof OWN_KEYS)[number]>;

/**
 * G検定のほかの資格の設定（design.md 3.5。PR 35）。シャッフルと文字の大きさは G検定と同じ設定（shared）を読み書きし、
 * 試験日・前回の出題条件・バックアップの日時はその資格の設定（own）に持つ
 */
export class CertificationSettingsStore implements SettingsStore {
  private cached: { readonly shared: Settings; readonly own: Settings; readonly merged: Settings } | undefined;

  constructor(
    private readonly shared: SettingsStore,
    private readonly own: SettingsStore,
  ) {}

  get(): Settings {
    const shared = this.shared.get();
    const own = this.own.get();
    if (this.cached?.shared !== shared || this.cached.own !== own) {
      const { examDate, lastCriteria, lastBackupAt } = own;
      this.cached = { shared, own, merged: Object.freeze({ ...shared, examDate, lastCriteria, lastBackupAt }) };
    }
    return this.cached.merged;
  }

  update(changes: Partial<Settings>): void {
    const isOwn = (key: string) => (OWN_KEYS as readonly string[]).includes(key);
    const entries = Object.entries(changes);
    const own = entries.filter(([key]) => isOwn(key));
    const shared = entries.filter(([key]) => !isOwn(key));
    if (own.length > 0) this.own.update(Object.fromEntries(own) as Partial<OwnSettings>);
    if (shared.length > 0) this.shared.update(Object.fromEntries(shared) as Partial<Settings>);
  }

  subscribe(listener: () => void): () => void {
    const unsubscribes = [this.shared.subscribe(listener), this.own.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }
}
