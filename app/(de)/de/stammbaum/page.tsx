import { AboutTree, aboutTree } from '@/components/shared/about';

export const metadata = aboutTree('de');
export default function Page() { return <AboutTree lang="de" />; }
