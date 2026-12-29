// Light, dark, or the same as the device. It's light until somebody chooses another in the app's settings. The app and the trees follow it in this browser; the website is always light.
import { mem } from './browser.ts';

/** The page's own paper colour, by day and by night (styles/colours.css). test/colours.test.js checks they're the same. */
export const DAY = '#eeede8', NIGHT = '#1b212d';
export type Look = 'device' | 'light' | 'dark';

/**
 * Goes in the head of the app's pages and runs before anything is drawn, so nobody sees a flash of the other colours.
 * The two tags go first because a browser takes the first one it finds. With "light" there's nothing to add: the page is already like that.
 */
export const lookScript = (night: string) => `(()=>{
const root=document.documentElement,read=()=>{try{return JSON.parse(localStorage.getItem('bisnonno-look'))}catch{}};
const tag=(name,content,media='')=>{const m=document.createElement('meta');m.name=name;m.content=content;m.media=media;m.dataset.own='';document.head.prepend(m)};
const wear=window.bisnonnoWear=(look=read())=>{
const set=look==='dark'||look==='device',scheme=look==='dark'?'dark':'light dark';
document.querySelectorAll('meta[data-own]').forEach((m)=>m.remove());
if(set){root.dataset.look=look;tag('theme-color','${night}',look==='device'?'(prefers-color-scheme: dark)':'');tag('color-scheme',scheme)}else delete root.dataset.look;
root.style.colorScheme=set?scheme:''};
wear();
addEventListener('storage',(e)=>{if(e.key==='bisnonno-look')wear()});
addEventListener('pageshow',(e)=>{if(e.persisted)wear()});
})()`.replaceAll('\n', '');

export const look = () => mem.get<Look>('look', 'light');
/** Changes the page at once, and the other tabs too. */
export function wear(to: Look) { mem.set('look', to); (window as unknown as { bisnonnoWear?: (look: Look) => void }).bisnonnoWear?.(to); }
