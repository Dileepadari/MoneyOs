/**
 * The cover with the logo on it, for the screens shown before anyone is signed in.
 *
 * @module auth-frame
 */
import type { ReactNode } from 'react';
import { CoverLines } from '@/components/money/art';
import logoMark from '@/assets/logo-mark.png';

/** @public */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mo-auth">
      <CoverLines />
      <div className="mo-wrap">
        <div className="mb-5 flex items-center gap-3">
          <img src={logoMark} alt="ADK Dev" className="w-14 dark:brightness-0 dark:invert" />
          <p className="mo-display text-4xl leading-none">MoneyOS</p>
        </div>
        {children}
      </div>
    </div>
  );
}
