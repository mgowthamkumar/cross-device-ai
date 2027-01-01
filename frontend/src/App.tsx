import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AppProvider } from './context/AppContext';
import { Dashboard } from './pages/Dashboard';
import { Devices } from './pages/Devices';
import { Security } from './pages/Security';
import { Settings } from './pages/Settings';
import { VoiceAssistant } from './pages/VoiceAssistant';

const routerBasename =
  import.meta.env.BASE_URL === '/' ? '/' : import.meta.env.BASE_URL.replace(/\/+$/, '');

export function App() {
  return (
    <BrowserRouter basename={routerBasename}>
      <AppProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/voice" element={<VoiceAssistant />} />
            <Route path="/devices" element={<Devices />} />
            <Route path="/security" element={<Security />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
