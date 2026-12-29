import { AboutTree, aboutTree } from '@/components/shared/about';

export const metadata = aboutTree('ru');
export default function Page() { return <AboutTree lang="ru" />; }
