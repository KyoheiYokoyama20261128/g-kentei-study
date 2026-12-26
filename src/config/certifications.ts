import type { MockExamPreset } from '../domain/exam/MockExam';
import type { MockExamRule } from '../domain/exam/selectForMockExam';
import type { CertificationCode } from '../domain/question/Certification';
import { DEFAULT_MOCK_EXAM_PRESET, EXAM_PACE_MS, MOCK_EXAM_PRESETS, SG_EXAM_PACE_MS, SG_MOCK_EXAM_PRESETS } from './mockExam';

/** 資格ごとに変わる名前と設定（design.md 2.2・5.3。PR 35）。科目の名前は subjects.ts */
export interface CertificationProfile {
  readonly name: string;
  /** ホームの見出し（狭いので短い名前） */
  readonly title: string;
  /** 問題の入れ方。教材の PDF（と追加問題ファイル）か、追加問題ファイルだけか */
  readonly material: 'textbook' | 'pack';
  readonly mockExam: {
    /** 選べる長さ（短い順。最初に選んでおくのは defaultPreset） */
    readonly presets: readonly MockExamPreset[];
    readonly defaultPreset: MockExamPreset;
    readonly rule: MockExamRule;
    /** 準備の画面の説明（本番のペース・出し方） */
    readonly notes: readonly string[];
  };
  /** 本番の1問あたりの時間（学習診断で平均の所要時間と比べる） */
  readonly examPaceMs: number;
}

export const CERTIFICATIONS: Readonly<Record<CertificationCode, CertificationProfile>> = {
  'g-kentei': {
    name: 'G検定',
    title: 'G検定 学習',
    material: 'textbook',
    mockExam: {
      presets: MOCK_EXAM_PRESETS,
      defaultPreset: DEFAULT_MOCK_EXAM_PRESET,
      rule: { source: 'textbook', weights: null },
      notes: ['本番（145問・100分）と同じく、1問あたり約41秒です。', '6科目から均等に、教材の PDF の問題だけで出します。'],
    },
    examPaceMs: EXAM_PACE_MS,
  },
  sg: {
    name: '情報セキュリティマネジメント試験',
    title: '情報セキュリティ',
    material: 'pack',
    mockExam: {
      presets: SG_MOCK_EXAM_PRESETS,
      defaultPreset: SG_MOCK_EXAM_PRESETS[0]!,
      rule: {
        source: 'all',
        // 60問のときの問題の数（科目A 48問・科目B 12問）。科目A の中の割合は、公開されている問題の並びに合わせた目安
        weights: { SG01: 8, SG02: 8, SG03: 10, SG04: 6, SG05: 16, SG06: 12 },
      },
      notes: ['本番（60問・120分）と同じく、1問あたり平均2分です。', '5問に1問が科目B（事例の問題）で、最後にまとめて出ます。先に時間を残しておきましょう。'],
    },
    examPaceMs: SG_EXAM_PACE_MS,
  },
};
