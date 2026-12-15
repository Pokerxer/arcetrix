// Title + breadcrumb for the account sub-pages under /profile/*.
import Link from 'next/link';
import { routes } from '@/config/routes';

export default function AccountPageHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mx-auto mb-6 w-full max-w-[1294px]">
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-gray-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-gray-900 hover:underline">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={routes.account.profile} className="hover:text-gray-900 hover:underline">
              My profile
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="font-medium text-gray-900">
            {title}
          </li>
        </ol>
      </nav>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
      <p className="mt-1 text-sm text-gray-500">{description}</p>
    </header>
  );
}
