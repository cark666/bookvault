import type { ButtonHTMLAttributes, Ref } from 'react';

import styles from './button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

/** Clases de botón reutilizables en enlaces que no deben ser un `<button>`. */
export function buttonClassName(variant: ButtonVariant = 'primary', extra?: string): string {
  return [styles.button, styles[variant], extra].filter(Boolean).join(' ');
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = 'primary',
  className,
  type = 'button',
  ref,
  ...rest
}: ButtonProps) {
  return <button ref={ref} type={type} className={buttonClassName(variant, className)} {...rest} />;
}
