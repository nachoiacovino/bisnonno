import type { ReactNode } from 'react';

/** The way in. go: something to do first; it takes them there when it's done. */
export const Google = ({ children, go }: { children: ReactNode; go?: () => void }) => <a data-press="google" href="/api/app/google/" onClick={go && ((e) => { e.preventDefault(); go(); })} className="inline-flex min-h-[3.2rem] w-full max-w-[22rem] items-center justify-center gap-3 border border-(--google-edge) bg-(--google) px-5 py-2.5 text-[1.05rem] font-semibold text-(--google-ink) no-underline hover:bg-(--google-hover)"><img src="/google.svg" alt="" width={20} height={20} />{children}</a>;
