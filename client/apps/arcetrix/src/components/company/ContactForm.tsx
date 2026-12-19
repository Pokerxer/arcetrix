"use client";

import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Arrow, mailto, whatsapp } from "@/components/site-chrome";
import { CORE_PLANS } from "@/content/core";
import { WEBSITE_PLANS } from "@/content/website-pricing";
import styles from "./company.module.css";
import contactStyles from "./contact.module.css";

const interests = [
  ["core", "Arcetrix Core demo"],
  ["websites", "Website design or management"],
  ["drinksharbour", "Selling on DrinksHarbour"],
  ["partnership", "Partnership"],
  ["support", "Existing Arcetrix service"],
  ["general", "General enquiry"],
];

function initialInterest(value: string | null) {
  const aliases = new Map([
    ["demo", "core"],
    ["core-demo", "core"],
    ["website", "websites"],
    ["site-project", "websites"],
    ["marketplace", "drinksharbour"],
    ["vendor", "drinksharbour"],
    ["billing", "support"],
  ]);
  const interest = aliases.get(value ?? "") ?? value;
  return interests.find(([id]) => id === interest)?.[0] ?? "general";
}

export function ContactForm() {
  const searchParams = useSearchParams();
  const interest = initialInterest(searchParams.get("interest"));
  const requestedPlan = searchParams.get("plan")?.toLowerCase();
  // Core plans match by name; website packages by id (links from /pricing/).
  const plan = interest === "websites"
    ? WEBSITE_PLANS.find(({ id }) => id === requestedPlan)?.name
    : CORE_PLANS.find(({ name }) => name.toLowerCase() === requestedPlan)?.name;

  return <EnquiryForm key={`${interest}-${plan ?? ""}`} initialTopic={interest} plan={plan} />;
}

function EnquiryForm({ initialTopic, plan }: { initialTopic: string; plan?: string }) {
  const [topic, setTopic] = useState(initialTopic);
  const [result, setResult] = useState<{ url: string; channel: "email" | "WhatsApp" } | null>(null);
  const selectedPlan = topic === initialTopic && (topic === "core" || topic === "websites") ? plan : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const field = (name: string) => String(input.get(name) ?? "").trim();
    const missing = ["name", "message"].find((name) => !field(name));
    if (missing) {
      const control = event.currentTarget.elements.namedItem(missing);
      if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
        control.setCustomValidity(missing === "name" ? "Enter your name." : "Enter a message.");
        control.reportValidity();
      }
      return;
    }
    const title = interests.find(([id]) => id === field("interest"))?.[1] ?? "General enquiry";
    const business = field("business");
    const country = field("country");
    // Which price book the visitor was looking at (src/components/region/region.ts).
    const region = document.documentElement.dataset.region === "ng" ? "Nigeria (NGN)" : "International (USD)";
    const body = [
      `Topic: ${title}`,
      ...(selectedPlan ? [`Plan: ${selectedPlan}`, `Prices viewed: ${region}`] : []),
      `Name: ${field("name")}`,
      ...(business ? [`Business: ${business}`] : []),
      ...(country ? [`Country: ${country}`] : []),
      "",
      field("message"),
    ].join("\n");
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;

    if (submitter?.value === "whatsapp") {
      const url = whatsapp(body);
      setResult({ url, channel: "WhatsApp" });
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    const url = `${mailto(title)}&body=${encodeURIComponent(body)}`;
    setResult({ url, channel: "email" });
    window.location.href = url;
  }

  return (
    <form
      className={contactStyles.form}
      onSubmit={submit}
      onChange={({ target }) => {
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          target.setCustomValidity("");
        }
        setResult(null);
      }}
    >
      <p className={contactStyles.formIntro}>We prepare a draft from your answers — you review and send it from your own email or WhatsApp.</p>
      <div className={contactStyles.formRow}>
        <label htmlFor="contact-name">Name
          <input id="contact-name" name="name" autoComplete="name" maxLength={120} required />
        </label>
        <label htmlFor="contact-business">Business <span>(optional)</span>
          <input id="contact-business" name="business" autoComplete="organization" maxLength={120} />
        </label>
      </div>
      <label htmlFor="contact-country">Country <span>(optional)</span>
        <input id="contact-country" name="country" autoComplete="country-name" maxLength={80} />
      </label>
      <label htmlFor="contact-interest">What are you contacting us about?
        <select id="contact-interest" name="interest" value={topic} onChange={(event) => setTopic(event.target.value)}>
          {interests.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {selectedPlan && <p className={contactStyles.planHint}>Plan: <strong>{selectedPlan}</strong> — added to your draft automatically.</p>}
      <label htmlFor="contact-message">Message
        <textarea id="contact-message" name="message" rows={5} maxLength={1000} required aria-describedby="contact-message-hint" />
      </label>
      <p className={contactStyles.fieldHint} id="contact-message-hint">Include a site link, a project goal or an invoice reference if relevant. Leave out passwords and payment details.</p>
      <div className={`${styles.actions} ${contactStyles.formActions}`}>
        <button className="primary" type="submit" value="email">Open email draft <Arrow /></button>
        <button className={contactStyles.outlineButton} type="submit" value="whatsapp">Open WhatsApp draft <Arrow diagonal /></button>
      </div>
      <div role="status">
        {result && (
          <p className={contactStyles.draftStatus}>
            Your draft is ready to review and send.{" "}
            <a
              href={result.url}
              target={result.channel === "WhatsApp" ? "_blank" : undefined}
              rel={result.channel === "WhatsApp" ? "noreferrer" : undefined}
            >
              Reopen {result.channel} draft
            </a>
          </p>
        )}
      </div>
    </form>
  );
}
