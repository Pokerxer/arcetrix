import { Suspense } from 'react';
import SearchResultContent from './SearchResultContent';

export default function SearchResult() {
  return (
    <Suspense fallback={
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-spin w-12 h-12 border-4 border-gray-200 border-t-gray-900 rounded-full"></div>
      </div>
    }>
      <SearchResultContent />
    </Suspense>
  );
}
