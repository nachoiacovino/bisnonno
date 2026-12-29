'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { APP_LANGS, inApp as T, lang } from '@/lib/say';
import type { AppLang } from '@/lib/types';
import { speak } from '@/lib/words.js';

export const homePage = () => (lang === 'es' ? '/es/' : '/');
export const GoogleButton = () => <p><a href="/api/app/google/" className="my-4 inline-flex min-h-[3.2rem] w-full max-w-[22rem] items-center justify-center gap-3 border border-(--google-edge) bg-(--google) px-5 py-2.5 text-[1.05rem] font-semibold text-(--google-ink) no-underline hover:bg-(--google-hover)"><img src="/google.svg" alt="" width={20} height={20} />{T('Continue with Google', 'Continuar con Google', 'Продолжить с Google')}</a></p>;
export const OtherLanguages = () => (Object.keys(APP_LANGS) as AppLang[]).filter((l) => l !== lang).map((l, i) => <span key={l}>{i > 0 && ' · '}<Button variant="plain" size="sm" onClick={() => speak(l)}>{APP_LANGS[l]}</Button></span>);
export const DoorPage = ({ children, home = false }: { children: ReactNode; home?: boolean }) => <main className="mx-auto max-w-120 px-5 pt-[8vh] pb-12"><p className="mb-10 font-heading text-[2.1rem] leading-none tracking-[-0.03em]">{home ? <a href={homePage()}>Bisnonno</a> : 'Bisnonno'}</p>{children}</main>;
