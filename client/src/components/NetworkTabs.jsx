import SectionTabs from './SectionTabs';
import { NETWORK_TABS } from '../lib/sections';

export default function NetworkTabs() {
  return <SectionTabs tabs={NETWORK_TABS} label="Netzwerk" />;
}
