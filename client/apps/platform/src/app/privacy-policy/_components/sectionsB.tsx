import React from 'react';
import * as Icon from 'react-icons/pi';
import {
  P, BulletList, Callout, DataTable, MailLink,
} from './ui';
import type { PolicySectionDef } from './sectionsA';

// ═══════════════════════════════════════════════════════════════════════════════
// PART B — Security, breach, retention, rights, alcohol, marketing, changes, contact
// ═══════════════════════════════════════════════════════════════════════════════

export const SECTIONS_B: PolicySectionDef[] = [
  {
    id: 'data-security',
    title: 'Data Security',
    icon: Icon.PiShieldCheckBold,
    Body: () => (
      <>
        <P>We use controls to protect account and order information, including:</P>
        <BulletList items={[
          'HTTPS for public web connections and hashed account passwords',
          'Access controls that scope merchant and operational records to the relevant business',
          'Audit logs for privileged actions',
        ]} />
        <Callout tone="danger">
          No method of transmission or storage is completely secure. While we work hard to protect your
          data, we cannot guarantee absolute security. If you suspect unauthorised access to your
          account, contact us immediately at <MailLink email="security@drinksharbour.com" />.
        </Callout>
      </>
    ),
  },

  {
    id: 'breach-notification',
    title: 'Data Breach Notification',
    icon: Icon.PiSirenBold,
    Body: () => (
      <>
        <P>When we act as controller and become aware of a personal data breach:</P>
        <BulletList items={[
          'We notify the NDPC within 72 hours when the breach is likely to pose a risk to people’s rights and freedoms.',
          'If the breach is likely to pose a high risk, we immediately communicate it to affected people in plain language with steps they can take to reduce harm, using public notice where the Act permits.',
          'We document personal data breaches. When we process affected data for a Merchant, we notify that Merchant as controller in accordance with the Act.',
        ]} />
      </>
    ),
  },

  {
    id: 'data-retention',
    title: 'Data Retention',
    icon: Icon.PiClockBold,
    Body: () => (
      <>
        <P>
          How long we keep personal data depends on its purpose, any legal recordkeeping duties,
          and whether the record is needed to resolve an open issue or claim.
        </P>
        <DataTable
          columns={['Data', 'How the retention period is determined']}
          rows={[
            ['Account and preference data', 'Based on whether the account or setting is active and whether records are still needed for security, legal obligations or an unresolved issue'],
            ['Synced Shop interests', 'Used for 30 days. Expired interests are removed when the profile is accessed or during retention cleanup. Turning sync off removes the account’s saved interests.'],
            ['Orders, invoices and payments', 'Based on applicable tax, accounting and dispute recordkeeping requirements'],
            ['Support messages and chatbot submissions', 'Based on the service requested, the need to resolve or follow up on the issue, and relevant provider settings'],
            ['Marketing choices', 'Based on the subscription and any record needed to honour your opt-out'],
            ['Privileged audit logs', 'Configured to expire after approximately seven years'],
            ['Usage and advertising events', 'Based on the configured retention period for the relevant service and provider'],
          ]}
        />
        <P>
          To ask how long we keep a particular record or to request deletion, email{' '}
          <MailLink email="privacy@drinksharbour.com" />.
        </P>
      </>
    ),
  },

  {
    id: 'your-rights',
    title: 'Your Rights',
    icon: Icon.PiUserBold,
    Body: () => (
      <>
        <P>Under the NDP Act, subject to the conditions that apply to each right, you can:</P>
        <BulletList items={[
          <><strong>Access and information</strong> — ask whether we hold your personal data, how we use and share it, and request a copy</>,
          <><strong>Rectification</strong> — ask us to correct inaccurate or incomplete data</>,
          <><strong>Erasure</strong> — request deletion of your data, subject to our legal obligations</>,
          <><strong>Portability</strong> — receive your data in a structured, machine-readable format</>,
          <><strong>Objection</strong> — object to processing for direct marketing at any time, and to other processing based on legitimate interests</>,
          <><strong>Restriction</strong> — ask us to restrict processing while a dispute is resolved</>,
          <><strong>Withdraw consent</strong> — where processing relies on consent, withdraw it at any time</>,
          <><strong>Automated decisions</strong> — where applicable, request human review, express your view and challenge decisions with legal or similarly significant effects</>,
          <><strong>Lodge a complaint</strong> — complain to the Nigeria Data Protection Commission (NDPC) if you believe your rights have been infringed</>,
        ]} />
        <P>To download your saved Shop interests or turn off sync and clear them, open Shop personalization in My Account.</P>
        <P>
          Email <MailLink email="privacy@drinksharbour.com" /> with the right you want to exercise and
          enough information to locate the relevant account or order. We may need to verify your
          identity. We handle requests without unreasonable delay and within applicable deadlines.
          For information held by a Merchant as controller, you can contact the Merchant or ask us
          to help identify the appropriate contact.
        </P>
      </>
    ),
  },

  {
    id: 'age-alcohol',
    title: 'Age Restriction & Children’s Privacy',
    icon: Icon.PiWineBold,
    Body: () => (
      <>
        <P>
          DrinksHarbour sells alcoholic beverages. Our Services are strictly for users aged{' '}
          <strong className="text-gray-800">18 years and older</strong>. We apply an age-verification
          screen that asks users to confirm they are at least 18. Proof of age may be requested at delivery.
        </P>
        <P>
          We do not knowingly collect personal data from anyone under 18. If we learn that a minor has
          provided us with personal data, we will delete it promptly. If you believe a minor has
          submitted data to us, contact <MailLink email="privacy@drinksharbour.com" />.
        </P>
      </>
    ),
  },

  {
    id: 'marketing',
    title: 'Marketing & Communications',
    icon: Icon.PiBellRingingBold,
    Body: () => (
      <>
        <P>We use your opt-in for direct marketing. You can withdraw it at any time:</P>
        <BulletList items={[
          'Unsubscribe from marketing emails using the link in any message',
          'Email our privacy contact to withdraw your marketing consent',
          'Opt out of personalised offers while continuing to receive essential service messages',
        ]} />
        <P>
          Transactional messages (order confirmations, delivery updates, security and account notices)
          are part of the Services and are not marketing — you will continue to receive these while you
          hold an account.
        </P>
      </>
    ),
  },

  {
    id: 'merchant-data',
    title: 'Merchant & Storefront Data',
    icon: Icon.PiStorefrontBold,
    Body: () => (
      <>
        <P>
          Because DrinksHarbour is a multi-tenant platform, some data is handled by the independent
          Merchant you buy from rather than by us:
        </P>
        <BulletList items={[
          'When a Merchant fulfils your order, it acts as an independent controller of the order data we pass to it and is responsible for its own lawful handling of that data',
          'A Merchant’s own branded storefront or in-store systems may collect additional data under its own privacy notice',
          'We provide Merchants with business tools (inventory, invoicing, POS, CRM) and process the related data as their service provider under contract',
          'We keep Merchants’ customer and operational data isolated from one another',
        ]} />
        <P>
          If you are unsure who controls specific data, contact us and we will help identify the right
          controller.
        </P>
      </>
    ),
  },

  {
    id: 'third-party',
    title: 'Third-Party Links',
    icon: Icon.PiLinkBold,
    Body: () => (
      <>
        <P>
          Our Services may contain links to third-party websites — including Merchant social pages,
          payment processors, and blog references. These sites have their own privacy policies, and we
          are not responsible for their content or practices.
        </P>
        <P>We encourage you to review the privacy policy of any third-party site you visit via a link on DrinksHarbour.</P>
      </>
    ),
  },

  {
    id: 'changes',
    title: 'Changes to This Policy',
    icon: Icon.PiNotePencilBold,
    Body: () => (
      <>
        <P>
          We update the date on this page when the notice changes. We communicate material changes
          where appropriate and ask for fresh consent when the law requires it.
        </P>
      </>
    ),
  },

  {
    id: 'contact',
    title: 'Contact Us',
    icon: Icon.PiEnvelopeBold,
    Body: () => (
      <>
        <P>For privacy enquiries, data-access requests, or to report a concern, use our privacy contact:</P>
        <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm">
          {([
            { icon: Icon.PiBuildings, label: 'DrinksHarbour Technologies Ltd', href: undefined },
            { icon: Icon.PiMapPin,     label: 'Abuja, Federal Capital Territory, Nigeria', href: undefined },
            { icon: Icon.PiEnvelope,   label: 'privacy@drinksharbour.com', href: 'mailto:privacy@drinksharbour.com' },
            { icon: Icon.PiShieldCheck, label: 'security@drinksharbour.com', href: 'mailto:security@drinksharbour.com' },
            { icon: Icon.PiHeadset,    label: 'support@drinksharbour.com', href: 'mailto:support@drinksharbour.com' },
          ] as const).map(({ icon: Ic, label, href }, i) => (
            <div key={i} className="flex items-center gap-2.5 text-gray-700">
              <Ic size={15} className="text-red-600 flex-shrink-0" />
              {href ? (
                <a href={href} className="text-red-700 font-semibold hover:underline">{label}</a>
              ) : (
                <span>{label}</span>
              )}
            </div>
          ))}
        </div>
        <P>
          You can lodge a complaint directly with the{' '}
          <a href="https://ndpc.gov.ng/" className="font-semibold text-red-700 underline">
            Nigeria Data Protection Commission (NDPC)
          </a>{' '}if you believe your personal data has been handled unlawfully.
        </P>
      </>
    ),
  },
];
