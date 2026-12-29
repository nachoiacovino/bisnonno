'use client';

import dynamic from 'next/dynamic';

// It speaks the browser's language and remembers things in it, so there's nothing a server could draw beforehand. It starts coming straight away.
const part = typeof window === 'undefined' ? null : import('@/components/app/online');
export const Online = dynamic(() => part ?? import('@/components/app/online'), { ssr: false });
