import Link from 'next/link';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { PiArrowLeft } from 'react-icons/pi';

export type BusinessEntry = '/business/dashboard' | '/business/register' | '/business/requests/create';
export function businessSignIn(returnTo: BusinessEntry) {
  return `/login?redirect=${encodeURIComponent(returnTo)}`;
}

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]';
export const businessButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#b20202] px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-55 ${focus}`;
export const quietButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#b20202] hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-55 ${focus}`;
const linkStyles = {
  default: businessButton,
  quiet: quietButton,
};

export function BusinessLink({ href, children, tone = 'default' }: { href: string; children: ReactNode; tone?: keyof typeof linkStyles }) {
  return <Link href={href} className={linkStyles[tone]}>{children}</Link>;
}

export function BusinessHeading({ title, description, back = '/business/dashboard', backLabel = 'Business dashboard' }: { title: string; description?: string; back?: string; backLabel?: string }) {
  return <header className="mb-5">
    <Link href={back} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#b20202] hover:underline underline-offset-4"><PiArrowLeft aria-hidden />{backLabel}</Link>
    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
    {description && <p className="mt-3 max-w-2xl leading-7 text-zinc-600">{description}</p>}
  </header>;
}

export const panel = 'rounded-lg border border-zinc-200 bg-white p-4 sm:p-6';
export const fieldClass = 'mt-1.5 min-h-11 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-base font-normal text-zinc-950 focus:border-[#b20202] focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-[#b20202]';

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string };
export function BusinessField({ label, ...props }: InputProps) {
  return <label className="block text-sm font-semibold">{label}<input className={fieldClass} {...props} /></label>;
}
type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string };
export function BusinessSelect({ label, children, ...props }: SelectProps) {
  return <label className="block text-sm font-semibold">{label}<select className={fieldClass} {...props}>{children}</select></label>;
}
type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string };
export function BusinessArea({ label, ...props }: TextAreaProps) {
  return <label className="block text-sm font-semibold">{label}<textarea rows={3} className={fieldClass} {...props} /></label>;
}

export function Notice({ message, error = false }: { message: string; error?: boolean }) {
  return <p role={error ? 'alert' : 'status'} className={`rounded-md border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-900' : 'border-zinc-200 bg-zinc-50 text-zinc-700'}`}>{message}</p>;
}
