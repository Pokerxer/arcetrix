import React from 'react';
import Link from 'next/link';
import * as Icon from 'react-icons/pi';
import {
  P, Lead, SubHeading, BulletList, Callout, DataTable, MailLink,
} from './ui';

export interface PolicySectionDef {
  id: string;
  title: string;
  icon: React.ElementType;
  Body: React.FC;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART A — Who we are, what we collect, how & why we use it, sharing, cookies
// ═══════════════════════════════════════════════════════════════════════════════

export const SECTIONS_A: PolicySectionDef[] = [
  {
    id: 'introduction',
    title: 'Introduction & Who We Are',
    icon: Icon.PiInfoBold,
    Body: () => (
      <>
        <Lead>
          DrinksHarbour Technologies Ltd (&ldquo;DrinksHarbour&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;our&rdquo;)
          operates the online beverage marketplace at{' '}
          <span className="font-semibold text-gray-800">drinksharbour.com</span> and the branded
          storefronts and business tools hosted on our platform. This Privacy Policy explains how we
          collect, use, share, and protect personal data when you use our website, storefronts,
          and services (together, the &ldquo;Services&rdquo;).
        </Lead>
        <P>
          DrinksHarbour is a <strong className="text-gray-800">multi-tenant platform</strong>. The
          central marketplace lists a single catalogue of beverages, but orders are routed to and
          fulfilled by independent partner businesses (&ldquo;Merchants&rdquo; or
          &ldquo;Tenants&rdquo;) that operate their own branded stores on our platform. This affects
          who controls your data:
        </P>
        <BulletList items={[
          <>When you browse the main marketplace, create a DrinksHarbour account, or place an order, DrinksHarbour is the <strong>data controller</strong>.</>,
          <>When a Merchant fulfils your order or you interact with a Merchant&rsquo;s own branded storefront, that Merchant acts as an <strong>independent data controller</strong> for the data it collects and uses through its own store and business tools, and its own privacy notice may also apply.</>,
          <>We share only the personal data a Merchant needs to fulfil and support your order (see &ldquo;How We Share Your Information&rdquo;).</>,
        ]} />
        <P>
          This notice describes how we handle personal data. When a choice is required, such as for
          optional tracking or direct marketing, we ask separately.
        </P>
      </>
    ),
  },

  {
    id: 'definitions',
    title: 'Key Definitions',
    icon: Icon.PiBookOpenTextBold,
    Body: () => (
      <>
        <P>To make this Policy clear, the following terms have specific meanings:</P>
        <BulletList items={[
          <><strong>Personal Data</strong> — any information relating to an identified or identifiable person (e.g. name, email, phone, delivery address, device identifiers).</>,
          <><strong>Processing</strong> — any operation performed on personal data, such as collecting, storing, using, sharing, or deleting it.</>,
          <><strong>Controller</strong> — the party that decides why and how personal data is processed.</>,
          <><strong>Processor / Sub-processor</strong> — a third party that processes personal data on a controller&rsquo;s behalf under contract (e.g. our payment, hosting, and email providers).</>,
          <><strong>Merchant / Tenant</strong> — an independent partner business that subscribes to DrinksHarbour, operates a branded storefront, and fulfils marketplace orders.</>,
          <><strong>NDP Act</strong> — the Nigeria Data Protection Act 2023. The Nigeria Data Protection Commission (&ldquo;NDPC&rdquo;) oversees it and issues implementation guidance.</>,
        ]} />
      </>
    ),
  },

  {
    id: 'information-we-collect',
    title: 'Information We Collect',
    icon: Icon.PiDatabaseBold,
    Body: () => (
      <>
        <P>
          We collect information you provide directly, information collected automatically as you use
          the Services, and information we receive from trusted third parties.
        </P>

        <SubHeading>Information you provide to us</SubHeading>
        <BulletList items={[
          'Identity & contact details — name, email address, phone number, and one or more delivery addresses when you register or checkout',
          'Account credentials — a securely hashed password, and (if enabled) multi-factor authentication settings',
          'Payment information — processed securely by our payment partners; we receive confirmation and limited transaction metadata but never store your raw card number or CVV',
          'Order & preference data — cart contents, order history, wishlists and communication preferences',
          'Shop personalization — if you enable account sync, we save catalogue interests from recent searches and product views to personalize Shop across devices. We use up to 30 days of activity and clear saved interests when you turn sync off.',
          'Loyalty data — your Corks & Points balance, tier, referrals, and reward activity',
          'Content you submit — reviews, support or WhatsApp messages, chatbot questions and any files or images you choose to upload',
          'Merchant onboarding data — for businesses applying to sell: business name, registration/CAC number, contact person, address, and payout bank details',
          'Age confirmation — the answer you give when asked to confirm that you are at least 18',
        ]} />

        <SubHeading>Information collected automatically</SubHeading>
        <BulletList items={[
          'Device & connection data — IP address, browser type, operating system, and device identifiers',
          'Optional usage measurement — page visits, referrer, visit duration and purchase events, subject to your analytics choice',
          'Cookies & local storage — as described in the Cookies & Tracking section',
          'Shopping and delivery location — the area, address or map location you supply to check availability or arrange delivery',
        ]} />

        <SubHeading>Information from third parties</SubHeading>
        <BulletList items={[
          'Authentication data when you choose to sign in with Google',
          'Payment confirmation and fraud/risk signals from Korapay and Paystack',
          'Delivery status updates from our logistics and courier partners',
          'Limited data from Merchants where you have transacted with their storefront',
        ]} />
      </>
    ),
  },

  {
    id: 'how-we-use',
    title: 'How We Use Your Information',
    icon: Icon.PiGearBold,
    Body: () => (
      <>
        <P>We use the information we collect to operate, secure, and improve the Services, specifically to:</P>
        <BulletList items={[
          'Process and fulfil your orders, including routing them to the relevant Merchant and arranging delivery',
          'Manage your account, authenticate logins, and enable multi-factor authentication',
          'Send transactional messages — order confirmations, delivery updates, receipts, and support replies — by email and SMS',
          'Operate the Corks & Points loyalty programme, referrals, and reward redemptions',
          'Ask customers to confirm their age and help prevent underage alcohol sales',
          'Detect, investigate, and prevent fraud, abuse, and unauthorised account access',
          'Personalise your experience — recommendations and relevant catalogue results (see AI & Automated Processing)',
          'Send marketing and offers where you have opted in — you can unsubscribe at any time',
          'Measure usage and campaign performance according to your analytics and marketing choices',
          'Comply with Nigerian law, including applicable tax, accounting, and data protection requirements',
          'Resolve disputes, enforce our Terms of Service, and protect the rights and safety of users, Merchants, and DrinksHarbour',
        ]} />
        <Callout tone="success">
          We do <strong>not</strong> sell your personal data. We do not share your data with third
          parties for their own independent marketing without your consent.
        </Callout>
      </>
    ),
  },

  {
    id: 'legal-bases',
    title: 'Legal Bases for Processing',
    icon: Icon.PiScalesBold,
    Body: () => (
      <>
        <P>
          The legal basis depends on why we process the data:
        </P>
        <DataTable
          columns={['Lawful basis', 'When we rely on it']}
          rows={[
            ['Contract or steps you request before entering a contract', 'Set up an account, answer purchase enquiries, process payment, deliver orders, provide order support and administer requested business services'],
            ['Consent', 'Sync Shop interests across your devices, send direct marketing and enable optional preference, analytics and advertising features according to your choices'],
            ['Legitimate interests', 'Protect accounts, detect abuse or fraud, and resolve disputes where those interests are balanced against your rights'],
            ['Legal obligation', 'To keep tax and transaction records, respond to lawful requests, and meet regulatory duties under Nigerian law'],
          ]}
        />
        <P>
          We need contact, order and delivery information to provide the services you request. Without
          it we may be unable to set up your account, accept an order or arrange delivery. Optional
          tracking and marketing are separate choices.
        </P>
        <P>
          Where processing is based on consent, withdrawing it will not affect the lawfulness of
          processing carried out before withdrawal. To withdraw consent or object to processing based
          on legitimate interests, contact <MailLink email="privacy@drinksharbour.com" />.
        </P>
      </>
    ),
  },

  {
    id: 'ai-processing',
    title: 'AI & Automated Processing',
    icon: Icon.PiRobotBold,
    Body: () => (
      <>
        <P>
          We use automated tools to search the catalogue and suggest products. Suggestions may change
          what you see while browsing. You choose what to order.
        </P>
        <P>
          When you use the optional chatbot, we process the text, relevant conversation history and
          images you provide to generate a reply or identify a product. These inputs may be sent to
          Anthropic for processing. Use our support channels for requests that require private account
          information, and keep passwords, card details and ID documents out of the chatbot.
        </P>
        <P>
          If an automated decision has a legal or similarly significant effect on you, you can ask
          about its effect, request human review, express your view and challenge the decision where
          the NDP Act applies. Contact <MailLink email="privacy@drinksharbour.com" />.
        </P>
      </>
    ),
  },

  {
    id: 'sharing',
    title: 'How We Share Your Information',
    icon: Icon.PiShareNetworkBold,
    Body: () => (
      <>
        <P>We share personal data only as necessary to deliver the Services and as described below:</P>
        <BulletList items={[
          <><strong>Merchants (Tenants)</strong> — your name, delivery address, contact number, and order details are shared with the Merchant fulfilling your order so they can prepare and dispatch it.</>,
          <><strong>Logistics & courier partners</strong> — name, phone, and delivery address are shared to complete delivery and provide tracking.</>,
          <><strong>Payment processors</strong> — Korapay (marketplace checkout, in Naira) and Paystack (subscription and recurring billing) receive the data needed to process payments securely.</>,
          <><strong>Infrastructure & service providers</strong> — cloud hosting, database, media (Cloudinary), chatbot (Anthropic), and communications providers that operate the platform on our behalf under contract.</>,
          <><strong>Measurement and advertising providers</strong> — with the relevant consent, event data and technical identifiers used to measure visits, site performance, or ad results.</>,
          <><strong>Professional & legal</strong> — auditors, advisers, or authorities where required by Nigerian law, court order, or to protect our legal rights and user safety.</>,
          <><strong>Business transfers</strong> — if DrinksHarbour is involved in a merger, acquisition, or asset sale, data may transfer under equivalent protections and with notice to you.</>,
        ]} />
        <P>
          Merchants handle the order data they receive for fulfilment. Providers that process data on
          our behalf act on our instructions. Providers such as payment services may also use certain
          information for their own legal or security obligations.
        </P>
      </>
    ),
  },

  {
    id: 'sub-processors',
    title: 'Service Providers & Third Parties',
    icon: Icon.PiStackBold,
    Body: () => (
      <>
        <P>
          The providers and categories below support the services you use:
        </P>
        <DataTable
          columns={['Provider', 'Purpose', 'Data involved']}
          rows={[
            ['Korapay', 'Marketplace payment processing (NGN)', 'Transaction & payment metadata'],
            ['Paystack', 'Subscription & recurring billing', 'Billing & payment metadata'],
            ['Cloudinary', 'Image storage & delivery', 'Uploaded images & derived tags'],
            ['Cloud hosting & database', 'Application hosting, storage & caching', 'Account, order & usage data'],
            ['Email & SMS provider', 'Transactional & opt-in messaging', 'Name, email, phone'],
            ['Google', 'Optional sign-in (OAuth)', 'Authentication profile data'],
            ['Anthropic', 'Optional chatbot replies and product identification', 'Messages, relevant history and submitted images'],
            ['Google Analytics and Vercel', 'Optional usage and performance measurement', 'Page and event details, technical data'],
            ['Google AdSense and configured social platforms', 'Optional advertising and conversion measurement', 'Ad events and technical identifiers'],
          ]}
        />
        <P>
          This list may change as our providers evolve. A current list is available on request at{' '}
          <MailLink email="privacy@drinksharbour.com" />.
        </P>
      </>
    ),
  },

  {
    id: 'international-transfers',
    title: 'International Data Transfers',
    icon: Icon.PiGlobeBold,
    Body: () => (
      <>
        <P>
          Our hosting, communication and other service providers may process information outside
          Nigeria. Sections 41–43 of the NDP Act govern these transfers. The transfer must have
          adequate safeguards under the Act or another basis the Act permits.
        </P>
        <P>
          You can ask which recipients or countries are involved and what basis or safeguards apply
          by emailing <MailLink email="privacy@drinksharbour.com" />.
        </P>
      </>
    ),
  },

  {
    id: 'cookies',
    title: 'Cookies & Tracking',
    icon: Icon.PiCookieBold,
    Body: () => (
      <>
        <P>We use cookies and similar technologies to keep the Services working and to improve them. The main categories are:</P>
        <DataTable
          columns={['Type', 'Purpose', 'Duration']}
          rows={[
            ['Essential', 'Authentication, cart, and checkout functionality', 'Session / 30 days'],
            ['Preference', 'Remembering settings and tailoring Shop order using recent catalogue interests', 'Shop interests are used for up to 30 days. Other preferences may last up to 1 year.'],
            ['Analytics', 'Understanding how visitors use the site (opt-in only)', 'Varies by provider'],
            ['Marketing', 'Showing relevant offers on partner platforms (opt-in only)', 'Varies by provider'],
          ]}
        />
        <P>
          You can change or withdraw optional choices through the{' '}
          <Link href="/cookie-policy#managing" className="font-semibold text-red-700 underline">
            cookie preferences
          </Link>{' '}or manage cookies through your browser settings. Disabling essential cookies
          can affect login and checkout.
        </P>
      </>
    ),
  },
];
