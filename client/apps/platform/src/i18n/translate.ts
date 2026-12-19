import type { Lang } from '../lib/market/market.ts';
import { en, type MessageKey, type Messages } from './messages.ts';
import { it } from './it.ts';
import { de } from './de.ts';

const BY_LANG: Record<Lang, Messages> = { en, it, de };

/** The string for `key` in `lang`, falling back to English; `{name}` placeholders filled from `vars`. */
export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = BY_LANG[lang]?.[key] ?? en[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translatorFor(lang: Lang): Translate {
  return (key, vars) => translate(lang, key, vars);
}

export { BY_LANG };
