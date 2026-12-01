import type { Ref, TextareaHTMLAttributes } from 'react';

import styles from './textarea.module.css';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ className, ref, ...rest }: TextareaProps) {
  return (
    <textarea
      ref={ref}
      className={[styles.textarea, className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
}
