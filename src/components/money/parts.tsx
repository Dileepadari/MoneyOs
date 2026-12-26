/**
 * Pieces every page shares: the band at the top, the paper things are written
 * on, and small round buttons.
 *
 * @module layout
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TornEdge } from './art';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  /** Shown on hover and read out, so it has to say what the button acts on. */
  label: string;
  tone?: 'plain' | 'solid' | 'danger';
}

/** A round button with a picture for a name. */
export function IconButton({ icon: Icon, label, tone = 'plain', className, ...props }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} className={cn('mo-icon', `mo-icon-${tone}`, className)} {...props}>
      <Icon aria-hidden="true" />
    </button>
  );
}

/** The title of an inside page, on the cover colour. */
export function PageHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mo-head">
      <div className="mo-wrap mo-head-row">
        <div className="min-w-0">
          <h1>{title}</h1>
          {children && <p>{children}</p>}
        </div>
        {actions && <div className="mo-head-actions">{actions}</div>}
      </div>
    </div>
  );
}

/** A till receipt: a day or a list, with a torn bottom. */
export function ReceiptPaper({ title, children, className }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <article className={cn('mo-receipt', className)}>
      <div className="mo-receipt-paper">
        {title && <h3>{title}</h3>}
        {children}
      </div>
      <TornEdge />
    </article>
  );
}

/** Said when a list is empty, with the one thing to do about it. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="mo-empty"><p>{children}</p>{action}</div>;
}
