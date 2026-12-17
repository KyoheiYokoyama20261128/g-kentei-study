import { DEFAULT_SETTINGS, type Settings, type SettingsStore } from '../application/settings/SettingsStore';

/** テスト用: メモリに持つ設定 */
export class InMemorySettingsStore implements SettingsStore {
  private settings: Settings;
  private readonly listeners = new Set<() => void>();

  constructor(initial: Partial<Settings> = {}) {
    this.settings = Object.freeze({ ...DEFAULT_SETTINGS, ...initial });
  }

  get(): Settings {
    return this.settings;
  }

  update(changes: Partial<Settings>): void {
    this.settings = Object.freeze({ ...this.settings, ...changes });
    for (const listener of [...this.listeners]) listener();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
