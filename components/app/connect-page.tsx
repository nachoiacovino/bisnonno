'use client';

import dynamic from 'next/dynamic';

// It speaks the browser's language and remembers things in it, so there's nothing a server could draw beforehand. It starts coming straight away.
const part = typeof window === 'undefined' ? null : import('@/components/connect');
export const Connect = dynamic(() => part ?? import('@/components/connect'), { ssr: false });
