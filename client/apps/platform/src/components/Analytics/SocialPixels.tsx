'use client';

import { useEffect } from 'react';
import Script from 'next/script';
import { startTikTokPixel } from '@/lib/tiktokPixel';

// Each pixel only loads when a real ID is configured — loading a placeholder ID
// sets third-party cookies for an account that doesn't exist.
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const TWITTER_PIXEL_ID = process.env.NEXT_PUBLIC_TWITTER_PIXEL_ID;

export default function SocialPixels() {
  useEffect(() => { startTikTokPixel(); }, []);

  return (
    <>
      {META_PIXEL_ID && (
      <Script id="meta-pixel" strategy="afterInteractive">
        {`
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${META_PIXEL_ID}');
          fbq('track', 'PageView');
        `}
      </Script>
      )}
      {TWITTER_PIXEL_ID && (
      <Script id="twitter-pixel" strategy="afterInteractive">
        {`
          !function(e,t,n,s,u,a){e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);
          },s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',
          a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a))}(window,document,'script');
          twq('config','${TWITTER_PIXEL_ID}');
        `}
      </Script>
      )}
    </>
  );
}
