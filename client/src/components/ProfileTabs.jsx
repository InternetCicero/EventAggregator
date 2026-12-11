import SectionTabs from './SectionTabs';
import { useAuth } from '../lib/auth';
import { profileTabs } from '../lib/sections';

export default function ProfileTabs() {
  const { status } = useAuth();
  return <SectionTabs tabs={profileTabs(status)} label="Profil" />;
}
