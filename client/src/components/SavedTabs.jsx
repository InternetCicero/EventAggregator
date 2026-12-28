import SectionTabs from './SectionTabs';
import { useAuth } from '../lib/auth';
import { savedTabs } from '../lib/sections';

export default function SavedTabs() {
  const { status } = useAuth();
  return <SectionTabs tabs={savedTabs(status)} label="Gemerkt" />;
}
