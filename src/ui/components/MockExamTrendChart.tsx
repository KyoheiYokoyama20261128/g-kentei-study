import { CERTIFICATIONS } from '../../config/certifications';
import type { MockExamPreset } from '../../domain/exam/MockExam';
import type { MockExamTrendPoint } from '../../domain/exam/MockExamTrend';
import { shortDateText, trendChartLabel, trendPercent } from '../format/mockExam';
import { useServices } from '../ServiceContext';

/**
 * 模試の正答率の推移のグラフ（S9。PR 23。design.md 5.3）。1本の折れ線で、長さの違う模試も正答率でまとめて並べる。
 * 点の形で長さを見分ける（短い順に ●・■・◆。G検定は 29問 ● / 58問 ■ / 145問 ◆。色だけに頼らない）。数は最新の点だけに添え、
 * 1回ずつの数は下の「これまでの結果」（表の代わり）で読める。読み上げはグラフ全体を1つの文で
 */

type Shape = 'circle' | 'square' | 'diamond';
const SHAPES: readonly Shape[] = ['circle', 'square', 'diamond'];

function shapeIn(presets: readonly MockExamPreset[], preset: MockExamPreset): Shape {
  const index = presets.findIndex((p) => p.questionCount === preset.questionCount && p.timeLimitMs === preset.timeLimitMs);
  return SHAPES[index] ?? 'circle';
}

// 図の座標（viewBox。幅いっぱいに伸ばす）
const WIDTH = 320;
const HEIGHT = 172;
const LEFT = 40;
const RIGHT = WIDTH - 24;
const TOP = 22;
const BOTTOM = 140;
const GRID = [0, 50, 100];

function Marker({ shape, x, y }: { shape: Shape; x: number; y: number }) {
  if (shape === 'square') return <rect className="trend-chart__marker" x={x - 5} y={y - 5} width={10} height={10} rx={1.5} />;
  if (shape === 'diamond') return <path className="trend-chart__marker" d={`M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z`} />;
  return <circle className="trend-chart__marker" cx={x} cy={y} r={5.5} />;
}

export function MockExamTrendChart({ points }: { points: readonly MockExamTrendPoint[] }) {
  const { certification } = useServices();
  const { presets } = CERTIFICATIONS[certification].mockExam;
  const shapeOf = (preset: MockExamPreset) => shapeIn(presets, preset);
  const span = RIGHT - LEFT;
  const xOf = (i: number) => (points.length === 1 ? LEFT + span / 2 : LEFT + (span * i) / (points.length - 1));
  const yOf = (percent: number) => BOTTOM - ((BOTTOM - TOP) * percent) / 100;
  const coords = points.map((p, i) => ({ x: xOf(i), y: yOf(trendPercent(p)), point: p }));
  const last = coords.at(-1);
  const first = coords[0];
  const shapes = SHAPES.filter((shape) => points.some((p) => shapeOf(p.preset) === shape));

  return (
    <figure className="trend-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={trendChartLabel(points)} className="trend-chart__svg">
        {GRID.map((percent) => (
          <g key={percent}>
            <line className={`trend-chart__grid${percent === 0 ? ' trend-chart__grid--base' : ''}`} x1={LEFT} x2={RIGHT} y1={yOf(percent)} y2={yOf(percent)} />
            <text className="trend-chart__axis" x={LEFT - 6} y={yOf(percent)} textAnchor="end" dominantBaseline="middle">
              {percent}%
            </text>
          </g>
        ))}
        {coords.length >= 2 && <polyline className="trend-chart__line" points={coords.map((c) => `${c.x},${c.y}`).join(' ')} />}
        {coords.map((c) => (
          <Marker key={c.point.examId} shape={shapeOf(c.point.preset)} x={c.x} y={c.y} />
        ))}
        {last !== undefined && (
          <text className="trend-chart__value" x={last.x} y={last.y - 12} textAnchor="end">
            {trendPercent(last.point)}%
          </text>
        )}
        {first !== undefined && (
          <text className="trend-chart__axis" x={first.x} y={HEIGHT - 8} textAnchor={coords.length === 1 ? 'middle' : 'start'}>
            {shortDateText(first.point.finishedAt)}
          </text>
        )}
        {last !== undefined && coords.length >= 2 && (
          <text className="trend-chart__axis" x={last.x} y={HEIGHT - 8} textAnchor="end">
            {shortDateText(last.point.finishedAt)}
          </text>
        )}
      </svg>
      {shapes.length >= 2 && (
        <figcaption className="trend-chart__legend" aria-hidden="true">
          {shapes.map((shape) => (
            <span key={shape} className="trend-chart__key">
              <svg viewBox="0 0 16 16" width="16" height="16">
                <Marker shape={shape} x={8} y={8} />
              </svg>
              {presets[SHAPES.indexOf(shape)]?.questionCount}問
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
