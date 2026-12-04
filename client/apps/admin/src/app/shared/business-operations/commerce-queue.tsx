'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PiArrowClockwise, PiPlusCircle } from 'react-icons/pi';
import { QueueCard, queueEmpty, queueGrid, queueLink, queueToolbar, QueueViewSwitch, type QueueView } from './queue-view';
import { routes } from '@/config/routes';
import { useBusinessResource } from './business-api';
import type { Quote } from './quote-types';
import { buttonClass, cell, date, Feedback, Heading, money, Pages, primary, Status, Table } from './ui';

export default function CommerceQueue({ orders = false }: { orders?: boolean }) {
  const [page, setPage] = useState(1);
  const [view, setView] = useState<QueueView>('list');
  const resource = useBusinessResource<Quote[]>(`/admin/${orders ? 'orders' : 'quotes'}?page=${page}&limit=25`);
  const quotes = resource.data?.data;
  const title = (quote: Quote) => orders ? quote.order?.orderNumber || 'Order' : `Version ${quote.version}`;
  const href = (quote: Quote) => `${routes.businessOperations}/requests/${quote.request}#${quote._id}`;

  return <>
    <Heading title={orders ? 'Business orders' : 'Business quotations'} actions={
      <>
        {orders && <Link href="/ecommerce/orders/whatsapp/create?business=1" className={primary}>
          <PiPlusCircle aria-hidden /> New business order
        </Link>}
        <button type="button" className={buttonClass} disabled={resource.busy} onClick={resource.reload}><PiArrowClockwise aria-hidden /> Refresh</button>
      </>
    }>
      {orders ? 'Open paid order records and review procurement progress. Use New business order for a business that is not yet registered.'
        : 'Review issued quotations, customer decisions and outstanding balances.'}
    </Heading>
    <div className={queueToolbar}>
      {resource.data?.pagination && <span role="status" className="text-sm text-gray-600">{resource.data.pagination.total} {orders ? 'orders' : 'quotations'}</span>}
      <QueueViewSwitch view={view} change={setView} />
    </div>
    <Feedback busy={resource.busy} error={resource.error} retry={resource.reload} />
    {quotes && (quotes.length ? view === 'grid'
      ? <ul className={queueGrid}>{quotes.map(quote => <QueueCard key={quote._id} title={title(quote)} href={href(quote)}
        status={quote.status} subtitle={quote.customer.registeredName}
        fields={[['Total', money(quote.total)], ['Outstanding', money(quote.balance)], ['Issued', date(quote.createdAt)]]} />)}</ul>
      : <Table headers={['Business', orders ? 'Order' : 'Quote version', 'Status', 'Total', 'Outstanding', 'Issued']}>
      {quotes.map((quote) => <tr key={quote._id}>
        <td className={cell}>{quote.customer.registeredName}</td>
        <td className={cell}><Link
          href={href(quote)}
          className={queueLink}
        >{title(quote)}</Link></td>
        <td className={cell}><Status value={quote.status} /></td>
        <td className={cell}>{money(quote.total)}</td>
        <td className={cell}>{money(quote.balance)}</td>
        <td className={cell}>{date(quote.createdAt)}</td>
      </tr>)}
    </Table> : <p className={queueEmpty}>No {orders ? 'business orders' : 'business quotations'} to show.</p>)}
    <Pages pagination={resource.data?.pagination} change={setPage} />
  </>;
}
