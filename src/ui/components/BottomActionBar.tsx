import type { ReactNode } from 'react';

/**
 * 画面下部に固定する主要ボタンのバー（片手で親指が届く位置。safe-area-inset-bottom を考慮）。
 * 読み上げのランドマーク（「操作」の領域）にして、VoiceOver のローターから飛べるようにする
 */
export function BottomActionBar({ children, stacked = false }: { children: ReactNode; stacked?: boolean }) {
  return (
    <div className="bottom-bar" role="region" aria-label="操作">
      {/* stacked: 2段（上の段は .bottom-bar__row で横に並べる。模試の画面。ページは page--with-tall-bar） */}
      <div className={`bottom-bar__inner${stacked ? ' bottom-bar__inner--stacked' : ''}`} role="toolbar">
        {children}
      </div>
    </div>
  );
}
