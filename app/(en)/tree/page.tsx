import { AboutTree, aboutTree } from '@/components/shared/about';

export const metadata = aboutTree('en');
export default function Page() { return <AboutTree lang="en" />; }
