"use client";
// Core contact dialog. It opens a prefilled email or WhatsApp message that the visitor sends.
// Links marked `data-contact="demo" | "talk"` open this dialog, with the contact page as their fallback.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import * as Icon from "react-icons/pi";
import { CONTACT_EMAIL, whatsapp } from "../site-chrome";

type Mode = "demo" | "talk";
type Via = "email" | "whatsapp";

const LOCATIONS = ["1 shop", "2–3 locations", "4–10 locations", "More than 10"];
const TIMES = ["Weekday morning", "Weekday afternoon", "Weekday evening", "Saturday", "Any time"];
// Optional qualifiers (tasks/homepage-leads.md). Product and staff bands follow the CORE_PLANS caps.
const CURRENT = ["Spreadsheets or paper", "Another software", "Nothing yet"];
const PRODUCTS = ["Up to 100", "101–500", "501–2,000", "More than 2,000"];
const STAFF = ["1", "2–3", "4–10", "More than 10"];
const TIMING = ["This month", "In 1–3 months", "Just researching"];

const field = "mt-1 block w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[15px] text-gray-900 outline-none transition-[border-color,box-shadow] focus:border-[#b20202] focus:ring-2 focus:ring-[#fecaca]";
const label = "block text-sm font-semibold text-gray-800";

export function buildMessage(mode: Mode, f: Record<string, string>) {
  const who = f.business || f.name;
  const subject = mode === "demo"
    ? `Arcetrix Core demo request${who ? ` — ${who}` : ""}`
    : `Arcetrix Core enquiry${f.plan ? ` — ${f.plan} plan` : ""}${who ? ` — ${who}` : ""}`;
  const rows: [string, string | undefined][] = [
    ["Name", f.name],
    ["Business", f.business],
    ["Email", f.email],
    ["Phone / WhatsApp", f.phone],
    ["What we sell", f.sells],
    ["Locations", f.locations],
    ["Tracks stock today with", f.current],
    ["Products", f.products],
    ["Staff who need a login", f.staff],
    ["Wants to start", f.timing],
    ["Plan of interest", f.plan],
    ["Best time for a demo", mode === "demo" ? f.time : undefined],
    ["Sent from", f.source],
  ];
  const body = [
    mode === "demo" ? "Hello Arcetrix, I'd like a demo of Arcetrix Core." : "Hello Arcetrix,",
    "",
    ...rows.filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}: ${v!.trim()}`),
    ...(f.message?.trim() ? ["", f.message.trim()] : []),
  ].join("\n");
  return { subject, body };
}

export function buildEmail(mode: Mode, f: Record<string, string>) {
  const { subject, body } = buildMessage(mode, f);
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsApp(mode: Mode, f: Record<string, string>) {
  const { subject, body } = buildMessage(mode, f);
  return whatsapp(`*${subject}*\n\n${body}`);
}

export default function ContactDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>("demo");
  const [plan, setPlan] = useState("");
  const [source, setSource] = useState("");
  const [sent, setSent] = useState<{ href: string; via: Via } | null>(null);
  const [error, setError] = useState("");
  const id = useId();

  const open = useCallback((m: Mode, p: string, s: string) => {
    setMode(m); setPlan(p); setSource(s); setSent(null); setError("");
    ref.current?.showModal();
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-contact]");
      if (!el) return;
      e.preventDefault();
      open(el.dataset.contact === "talk" ? "talk" : "demo", el.dataset.plan ?? "", el.dataset.source ?? "");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [open]);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const via: Via = submitter?.value === "whatsapp" ? "whatsapp" : "email";
    if (via === "email" && !f.email?.trim() && !f.phone?.trim()) {
      setError("Add an email or a phone number so we can reply, or send it on WhatsApp.");
      return;
    }
    setError("");
    if (via === "whatsapp") {
      const href = buildWhatsApp(mode, { ...f, plan, source });
      setSent({ href, via });
      window.open(href, "_blank", "noopener");
    } else {
      const href = buildEmail(mode, { ...f, plan, source });
      setSent({ href, via });
      window.location.href = href;
    }
  };

  const close = () => ref.current?.close();
  const title = mode === "demo" ? "Book a demo of Arcetrix Core" : "Talk to us about Arcetrix Core";

  return <dialog ref={ref} aria-labelledby={`${id}-t`} className="core-dialog m-auto w-[min(36rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-gray-100 bg-white p-0 text-left text-gray-900 shadow-2xl"
    onClick={e => { if (e.target === ref.current) close(); }}>
    <div className="p-6 sm:p-8">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#ffe4e6] text-[#9a0101]">
            {mode === "demo" ? <Icon.PiCalendarCheck size={22} aria-hidden/> : <Icon.PiChatCircleText size={22} aria-hidden/>}
          </span>
          <h2 id={`${id}-t`} className="text-xl font-bold">{title}</h2>
          <p className="mt-1 text-sm text-[#484848]">
            {mode === "demo"
              ? "Tell us a little about your business and when suits you. We'll reply to arrange a time and walk you through Core."
              : "Ask us anything about Core, plans or setup."}
            {plan && <> Plan: <strong className="text-gray-900">{plan}</strong>.</>}
          </p>
        </div>
        <button type="button" onClick={close} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label="Close">
          <Icon.PiX size={20} aria-hidden/>
        </button>
      </div>

      {sent ? <div role="status" className="rounded-2xl border border-[#fecaca] bg-[#fff1f2] p-5">
        <p className="flex items-center gap-2 font-semibold text-gray-900">
          {sent.via === "whatsapp"
            ? <><Icon.PiWhatsappLogo size={20} className="text-[#128c7e]" aria-hidden/> Your WhatsApp message is ready</>
            : <><Icon.PiEnvelopeSimpleOpen size={20} className="text-[#b20202]" aria-hidden/> Your email is ready to send</>}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#484848]">
          {sent.via === "whatsapp" ? "WhatsApp should have opened with your details filled in." : "Your email app should have opened with your details filled in."}{" "}
          <strong className="text-gray-900">Press Send</strong> and we&apos;ll get back to you.
        </p>
        <p className="mt-3 text-sm text-[#484848]">
          Nothing opened? <a href={sent.href} target={sent.via === "whatsapp" ? "_blank" : undefined} rel="noopener" className="font-semibold text-[#9a0101] underline underline-offset-2">Try again</a> or write to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-[#9a0101] underline underline-offset-2">{CONTACT_EMAIL}</a>.
        </p>
        <button type="button" onClick={close} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#b20202] px-6 text-sm font-bold text-white hover:bg-[#9a0101]">Done</button>
      </div>

      : <form onSubmit={onSubmit} noValidate={false} className="grid gap-4 sm:grid-cols-2">
        <label className={`${label} sm:col-span-1`}>Your name *
          <input name="name" required autoComplete="name" className={field}/>
        </label>
        <label className={`${label} sm:col-span-1`}>Business name
          <input name="business" autoComplete="organization" className={field}/>
        </label>
        <label className={label}>Email
          <input name="email" type="email" autoComplete="email" className={field}/>
        </label>
        <label className={label}>Phone
          <input name="phone" type="tel" autoComplete="tel" className={field}/>
        </label>
        <label className={`${label} sm:col-span-2`}>What do you sell?
          <input name="sells" placeholder="e.g. groceries, fashion, building materials" className={field}/>
        </label>
        <label className={label}>Locations
          <select name="locations" defaultValue="" className={field}>
            <option value="">Choose…</option>
            {LOCATIONS.map(o => <option key={o}>{o}</option>)}
          </select>
        </label>
        {mode === "demo" ? <label className={label}>Best time for a demo
          <select name="time" defaultValue="" className={field}>
            <option value="">Choose…</option>
            {TIMES.map(o => <option key={o}>{o}</option>)}
          </select>
        </label> : <div className="hidden sm:block"/>}
        <label className={label}>How do you track stock today?
          <select name="current" defaultValue="" className={field}>
            <option value="">Choose…</option>
            {CURRENT.map(o => <option key={o}>{o}</option>)}
          </select>
        </label>
        <label className={label}>Roughly how many products?
          <select name="products" defaultValue="" className={field}>
            <option value="">Choose…</option>
            {PRODUCTS.map(o => <option key={o}>{o}</option>)}
          </select>
        </label>
        <label className={label}>Staff who need a login
          <select name="staff" defaultValue="" className={field}>
            <option value="">Choose…</option>
            {STAFF.map(o => <option key={o}>{o}</option>)}
          </select>
        </label>
        <label className={label}>When do you want to start?
          <select name="timing" defaultValue="" className={field}>
            <option value="">Choose…</option>
            {TIMING.map(o => <option key={o}>{o}</option>)}
          </select>
        </label>
        <label className={`${label} sm:col-span-2`}>{mode === "demo" ? "Anything we should know?" : "Your message *"}
          <textarea name="message" rows={3} required={mode === "talk"} className={field}/>
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-[#b20202] sm:col-span-2">{error}</p>}
        <div className="flex flex-col gap-3 pt-1 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="submit" name="via" value="whatsapp" className="inline-flex min-h-12 flex-shrink-0 items-center justify-center gap-2 rounded-xl border border-[#128c7e]/30 bg-[#e7f8f3] px-6 text-sm font-bold text-[#075e54] transition-transform active:scale-95 hover:bg-[#d3f2e9]">
            <Icon.PiWhatsappLogo size={18} aria-hidden/> Send on WhatsApp
          </button>
          <button type="submit" name="via" value="email" className="inline-flex min-h-12 flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-[#b20202] px-6 text-sm font-bold text-white shadow-lg transition-transform active:scale-95 hover:bg-[#9a0101]">
            <Icon.PiEnvelopeSimple size={16} aria-hidden/> {mode === "demo" ? "Request by email" : "Send by email"}
          </button>
        </div>
        <p className="text-xs text-gray-500 sm:col-span-2">Opens WhatsApp or your email app with this filled in. Nothing is sent until you press Send.</p>
      </form>}
    </div>
  </dialog>;
}
