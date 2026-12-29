// Light, dark, or the same as the device. It's chosen in the app's settings, and every page on this address follows it in this browser.
import { mem } from './browser.ts';

/** The page's own paper colour, by day and by night (styles/colours.css). test/colours.test.js checks they're the same. */
export const DAY = '#eeede8', NIGHT = '#1b1a17';
export type Look = 'device' | 'light' | 'dark';

/**
 * Goes in the head of every page and runs before anything is drawn, so nobody sees a flash of the other colours.
 * The two tags go first because a browser takes the first one it finds. With "device" there's nothing to add: the page does it by itself.
 */
export const lookScript = (day: string, night: string) => `(()=>{
const root=document.documentElement,read=()=>{try{return JSON.parse(localStorage.getItem('bisnonno-look'))}catch{}};
const tag=(name,content)=>{const m=document.createElement('meta');m.name=name;m.content=content;m.dataset.own='';document.head.prepend(m)};
const wear=window.bisnonnoWear=(look=read())=>{
const set=look==='light'||look==='dark';
document.querySelectorAll('meta[data-own]').forEach((m)=>m.remove());
if(set){root.dataset.look=look;tag('theme-color',look==='dark'?'${night}':'${day}');tag('color-scheme',look)}else delete root.dataset.look;
root.style.colorScheme=set?look:'';
document.querySelectorAll('source[data-night]').forEach((s)=>{s.media=look==='dark'?'all':look==='light'?'not all':'(prefers-color-scheme: dark)'})};
wear();
addEventListener('storage',(e)=>{if(e.key==='bisnonno-look')wear()});
addEventListener('pageshow',(e)=>{if(e.persisted)wear()});
})()`.replaceAll('\n', '');

export const look = () => mem.get<Look>('look', 'device');
/** Changes the page at once, and the other tabs too. */
export function wear(to: Look) { mem.set('look', to); (window as unknown as { bisnonnoWear?: (look: Look) => void }).bisnonnoWear?.(to); }
