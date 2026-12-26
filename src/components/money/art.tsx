/**
 * The drawings: the fine lines printed on money, the wallet, coins and the clay pot.
 *
 * @module money-art
 */
import { useId, type ReactNode } from 'react';

function rosettePath(radius: number, wobble: number, petals: number, k: number): string {
  let d = '';
  for (let i = 0; i <= 200; i++) {
    const t = (i / 200) * Math.PI * 2;
    const r = radius * (0.42 + k * 0.05) + wobble * Math.sin(petals * t + k * 0.52);
    d += `${i ? 'L' : 'M'}${(r * Math.cos(t)).toFixed(1)} ${(r * Math.sin(t)).toFixed(1)}`;
  }
  return `${d}z`;
}

function wavePaths(width: number, y: number, gap: number, height: number, length: number, count: number): string {
  let d = '';
  for (let k = 0; k < count; k++) {
    for (let x = 0; x <= width; x += 12) d += `${x ? 'L' : 'M'}${x} ${(y + k * gap + height * Math.sin(x / length + k * 0.55)).toFixed(1)}`;
  }
  return d;
}

// Drawn once for the whole app: none of them depend on props.
const BIG_ROSETTE = Array.from({ length: 14 }, (_, k) => rosettePath(430, 26, 18, k)).join('');
const SMALL_ROSETTE = Array.from({ length: 9 }, (_, k) => rosettePath(78, 7, 12, k)).join('');
const COVER_WAVES = wavePaths(1440, 560, 11, 16, 74, 13);
const PAPER_WAVES = wavePaths(1200, 4, 6.5, 9, 40, 42);

/** The pattern behind the top of the home page. */
export function CoverLines() {
  return (
    <svg aria-hidden="true" className="mo-cover-lines" viewBox="0 0 1440 700" preserveAspectRatio="xMidYMid slice">
      <path transform="translate(1010 390)" d={BIG_ROSETTE} /><path d={COVER_WAVES} />
    </svg>
  );
}

/** The faint security print on a cheque or a banknote. */
export function PaperLines() {
  return <svg aria-hidden="true" className="mo-paper-lines" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMid slice"><path d={PAPER_WAVES} /></svg>;
}

export function Rosette({ className }: { className?: string }) {
  return <svg aria-hidden="true" className={className} viewBox="-86 -86 172 172"><path d={SMALL_ROSETTE} /></svg>;
}

export interface Note {
  id: string;
  name: string;
  amount: string;
}

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

const NOTE_SPOTS = [
  { at: 'translate(72 128) rotate(-4 235 106)', big: true },
  { at: 'translate(122 56) rotate(2 235 106)', big: false },
  { at: 'translate(170 -6) rotate(9 235 106)', big: false },
];

/** A wallet with a note for each account, the fullest in front. */
export function Wallet({ notes, more }: { notes: Note[]; more: number }) {
  const shown = notes.slice(0, 3);
  const label = shown.length
    ? `Your wallet: ${shown.map((n) => `${n.name} ${n.amount}`).join(', ')}${more ? `, and ${more} more` : ''}`
    : 'An empty wallet';
  return (
    <svg role="img" aria-label={label} className="mo-wallet" viewBox="0 -46 700 566">
      {shown.map((n, i) => ({ n, i, spot: NOTE_SPOTS[i] })).reverse().map(({ n, i, spot }) => (
        <g key={n.id} transform={spot.at} className={`mo-note-${i}`}>
          <path className="mo-note-shade" d="M0 6h470v212H0z" transform="translate(6 8)" />
          <path className="mo-note-paper" d="M0 0h470v212H0z" />
          <path className="mo-note-line" d="M10 10h450v192H10z" strokeWidth="2" />
          <path className="mo-note-line" transform={`translate(372 ${spot.big ? 106 : 146})`} d={SMALL_ROSETTE} strokeWidth="0.9" opacity="0.75" />
          {spot.big ? (
            <>
              <text x="28" y="48" className="mo-note-name">{short(n.name, 24)}</text>
              <text x="26" y="106" className="mo-note-sum" fontSize={n.amount.length > 11 ? 40 : 52}>{n.amount}</text>
            </>
          ) : (
            <>
              <text x="28" y="48" className="mo-note-name">{short(n.name, 16)}</text>
              <text x="438" y="49" textAnchor="end" className="mo-note-sum" fontSize="30">{n.amount}</text>
            </>
          )}
        </g>
      ))}
      <path className="mo-wallet-back" d="M44 318c0-16 12-26 28-26h556c16 0 28 10 28 26v202H44z" />
      <path className="mo-wallet-front" d="M44 342c180 34 432 34 612 0v178H44z" />
      <path className="mo-wallet-stitch" d="M58 362c176 32 408 32 584 0v158" />
      <path className="mo-wallet-back" d="M520 404h136v74H520c-22 0-37-15-37-37s15-37 37-37z" />
      <circle className="mo-wallet-stud" cx="526" cy="441" r="15" /><circle className="mo-wallet-stud-in" cx="526" cy="441" r="8" />
    </svg>
  );
}

const LEAN = [0, 2, -1, 1, -2, 1, 0, 2, -1, 0];

/** Ten coins for a limit. The ones already spent are left as outlines. */
export function CoinStack({ left }: { left: number }) {
  return (
    <svg aria-hidden="true" className="mo-coins" viewBox="0 0 120 196">
      <g className="mo-coins-gone">
        {Array.from({ length: 10 - left }, (_, i) => (
          <path key={i} transform={`translate(0 ${150 - (left + i) * 14})`} d="M8 27c0 8 23 14 52 14s52-6 52-14" />
        ))}
        <path d="M8 28v136M112 28v136" /><ellipse cx="60" cy="28" rx="52" ry="14" />
        {left === 0 && <path d="M8 164c0 8 23 14 52 14s52-6 52-14" />}
      </g>
      {Array.from({ length: left }, (_, i) => (
        <g key={i} className="mo-coin" transform={`translate(${LEAN[i]} ${150 - i * 14})`}>
          <path d="M8 16v11c0 8 23 14 52 14s52-6 52-14V16z" />
          <ellipse className="mo-coin-top" cx="60" cy="16" rx="52" ry="14" /><ellipse className="mo-coin-ring" cx="60" cy="16" rx="40" ry="9.6" />
        </g>
      ))}
    </svg>
  );
}

const POT = 'M160 34C70 34 26 88 26 142c0 52 44 94 134 94s134-42 134-94c0-54-44-108-134-108z';

/** A clay money pot, filled as far as the goal has got. */
export function MoneyPot({ filled, children }: { filled: number; children?: ReactNode }) {
  const id = useId();
  const share = Math.min(1, Math.max(0, filled));
  const top = 236 - share * 202;
  return (
    <svg aria-hidden="true" className="mo-pot" viewBox="0 0 320 236">
      <defs><clipPath id={id}><path d={POT} /></clipPath></defs>
      <path className="mo-pot-clay" d={POT} />
      {share > 0 && (
        <g clipPath={`url(#${id})`}>
          <path className="mo-pot-full" d={`M0 ${top}q80 12 160 0t160 0V240H0z`} /><path className="mo-pot-level" d={`M0 ${top}q80 12 160 0t160 0`} />
        </g>
      )}
      {children}
      <path className="mo-pot-lid" d="M118 34c4-14 14-20 42-20s38 6 42 20z" /><path className="mo-pot-slot" d="M128 50h64" />
      <g transform="translate(146 4) rotate(12)"><circle className="mo-pot-coin" cx="16" cy="16" r="19" /><text x="16" y="23" textAnchor="middle">₹</text></g>
    </svg>
  );
}

/** The torn bottom edge of a receipt. */
export function TornEdge() {
  const teeth = Array.from({ length: 10 }, () => 'l-10 10-10-10').join('');
  return <svg aria-hidden="true" className="mo-torn" viewBox="0 0 200 12" preserveAspectRatio="none"><path d={`M0 0h200v2${teeth}z`} /></svg>;
}
