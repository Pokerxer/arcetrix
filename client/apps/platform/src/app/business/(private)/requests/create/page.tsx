import type { Metadata } from 'next';
import RequestWorkspace from '../../../_components/RequestWorkspace';

export const metadata: Metadata = { title: 'Create a procurement request' };

export default function CreateRequestPage() { return <RequestWorkspace />; }
