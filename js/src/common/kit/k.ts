import type { ComponentAttrs } from 'flarum/common/Component';
import P from './prefix';

/** Every kit piece takes a className for the caller's own hook. */
export interface KitAttrs extends ComponentAttrs {
  className?: string;
}

/** A kit class name under this extension's prefix: k('Card', 'title') is "Prefix-Card-title". */
export default function k(...parts: string[]): string {
  return [P].concat(parts).join('-');
}

/** Join class names, skipping empty ones. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
