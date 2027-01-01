import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { AssistantStatusHero } from '../components/dashboard/AssistantStatusHero';
import { DeviceCard } from '../components/dashboard/DeviceCard';
import { QuickActionsPanel } from '../components/dashboard/QuickActionsPanel';
import { RecentActivityFeed } from '../components/dashboard/RecentActivityFeed';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function Dashboard() {
  useDocumentTitle('Dashboard');
  const { devices, pingDevice } = useApp();

  const featuredDevices = devices.slice(0, 4);

  return (
    <>
      <PageHeader
        eyebrow="Command Center"
        title="Dashboard"
        description="Monitor Synapse AI status, inspect paired Windows and Android devices, and trigger simulated cross-device actions."
      />

      <AssistantStatusHero />

      <section aria-labelledby="connected-devices-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="connected-devices-heading" className="text-lg font-semibold text-slate-50">
              Connected Devices
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Showing {featuredDevices.length} of {devices.length} mock endpoints
            </p>
          </div>
          <Link
            to="/devices"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] transition-colors hover:bg-blue-500/10"
          >
            <span>View all devices</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {featuredDevices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              onPing={pingDevice}
              compact
            />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <QuickActionsPanel />
        </div>
        <div className="xl:col-span-7">
          <RecentActivityFeed />
        </div>
      </div>
    </>
  );
}
