'use client';

import { gtagEvent } from '@/lib/gtag';
import type { EnquiryType } from '@/lib/commercialPages';
import type { WizardStepId } from '@/lib/wizardState';

/** A contact-link click is intent, not proof that a message or order was sent. */
export function trackCommercialEnquiry(type: EnquiryType): void {
  gtagEvent('commercial_enquiry_click', { enquiry_type: type, contact_method: 'whatsapp' });
}

/** Call only after the contact API accepts the message. Never include its content. */
export function trackContactLead(subject: string): void {
  const allowed = ['order', 'delivery', 'product', 'vendor', 'payment', 'returns', 'other'];
  try {
    gtagEvent('generate_lead', { lead_type: 'contact', contact_subject: allowed.includes(subject) ? subject : 'other' });
  } catch {
    // A failed analytics tag must not turn an accepted enquiry into a form error.
  }
}

/** Accepted staff-planning enquiry. Only a public occasion category reaches analytics. */
export function trackOccasionLead(occasion: string): void {
  const allowed = ['weddings', 'corporate', 'house-parties', 'gifting', 'bulk'];
  try {
    gtagEvent('generate_lead', { lead_type: 'occasion', occasion_type: allowed.includes(occasion) ? occasion : 'other' });
  } catch {
    // Analytics must never change an accepted request into an error or retry.
  }
}

const wizardAllowlisted = (occasion: string) => (['weddings', 'corporate', 'house-parties', 'gifting', 'bulk'].includes(occasion) ? occasion : 'other');

/** Non-PII planner funnel: which step was reached (never budget, notes or free text). */
export function trackWizardStep(step: string, phase: 'start' | 'complete'): void {
  try {
    gtagEvent(phase === 'start' ? 'wizard_start' : 'wizard_step', { wizard_step: step });
  } catch {
    // Analytics failure must never break the planner.
  }
}

/** Accepted wizard request — same allowlist as the occasion lead event. */
export function trackWizardComplete(occasion: string): void {
  try {
    gtagEvent('wizard_complete', { occasion_type: wizardAllowlisted(occasion) });
  } catch {
    // Analytics failure must never change an accepted request into an error.
  }
}
