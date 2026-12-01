import type { InputHTMLAttributes, Ref } from 'react';

import styles from './input.module.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>;
}

export function Input({ className, ref, ...rest }: InputProps) {
  return (
    <input ref={ref} className={[styles.input, className].filter(Boolean).join(' ')} {...rest} />
  );
}
