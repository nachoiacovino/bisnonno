// The photos of the invented family, for the website. On a computer they're read from demo/pages like anybody's.
import g1 from './pages/g1.jpg';
import g2 from './pages/g2.jpg';
import g3 from './pages/g3.jpg';
import g4 from './pages/g4.jpg';
import g5 from './pages/g5.jpg';
import g6 from './pages/g6.jpg';
import g7 from './pages/g7.jpg';
import g8 from './pages/g8.jpg';
import g9 from './pages/g9.jpg';
import g10 from './pages/g10.jpg';

export const pages: Record<string, string> = Object.fromEntries(Object.entries({ g1, g2, g3, g4, g5, g6, g7, g8, g9, g10 }).map(([k, x]) => [`${k}.jpg`, x.src]));
