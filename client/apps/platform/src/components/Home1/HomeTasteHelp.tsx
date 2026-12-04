'use client';

import { PiSparkleFill } from 'react-icons/pi';
import { OPEN_CHATBOT_EVENT, TASTE_PROMPTS } from './home-engagement';

// "Need help choosing a drink?" — each taste opens the existing Ask AI chat with
// a ready-to-send draft (ChatbotWidget listens for OPEN_CHATBOT_EVENT).
export default function HomeTasteHelp() {
  const open = (text: string) => {
    document.dispatchEvent(new CustomEvent(OPEN_CHATBOT_EVENT, { detail: { text } }));
  };
  return (
    <section aria-labelledby="home-taste-help" className="bg-white py-4">
      <div className="container mx-auto px-3">
        <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
              <PiSparkleFill aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 id="home-taste-help" className="text-base font-bold text-gray-900">Need help choosing a drink?</h2>
              <p className="text-sm text-gray-600">Pick a taste and ask our AI assistant.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {TASTE_PROMPTS.map(({ label, prompt }) => (
              <button
                key={label}
                type="button"
                onClick={() => open(prompt)}
                className="min-h-10 rounded-full border border-gray-300 bg-white px-4 text-sm font-medium text-gray-800 hover:border-red-300 hover:text-red-700"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
