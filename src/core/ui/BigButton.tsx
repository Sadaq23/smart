import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'in' | 'out' | 'neutral';

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function BigButton({ variant = 'primary', className = '', ...props }: BigButtonProps) {
  return (
    <button
      className={`big-btn btn-${variant} ${className}`.trim()}
      {...props}
    />
  );
}
