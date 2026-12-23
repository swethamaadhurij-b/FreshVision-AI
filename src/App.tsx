/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DetectionPage } from './pages/DetectionPage.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ProjectKitPage } from './pages/ProjectKitPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import type { AppPage, AuthUser, InspectionRecord } from './types.ts';

const GUEST_STORAGE_KEY = 'freshvision_guest_inspections_v1';

function loadGuestRecords(): InspectionRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InspectionRecord[]) : [];
  } catch {
    return [];
  }
}

function saveGuestRecords(records: InspectionRecord[]): void {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(records.slice(0, 60)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null); // In-memory bearer token only
  const [records, setRecords] = useState<InspectionRecord[]>(() => loadGuestRecords());
  const [pendingSampleId, setPendingSampleId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3200);
  }, []);

  // Persist guest records locally only when signed out
  useEffect(() => {
    if (!user) {
      saveGuestRecords(records);
    }
  }, [records, user]);

  const fetchUserInspections = useCallback(async (authToken: string) => {
    const res = await fetch('/api/inspections', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.records ?? []) as InspectionRecord[];
  }, []);

  const handleNavigate = useCallback((page: AppPage) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleInspectSample = useCallback((sampleId: string) => {
    setPendingSampleId(sampleId);
    setCurrentPage('detect');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleRecordCreated = useCallback(
    (record: InspectionRecord) => {
      setRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
      showToast(
        `${record.produceType}: ${record.prediction} (${record.confidence.toFixed(1)}%)`
      );
    },
    [showToast]
  );

  const handleDeleteRecord = useCallback(
    async (id: string) => {
      if (token) {
        try {
          const res = await fetch(`/api/inspections/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            showToast('Could not delete inspection record.');
            return;
          }
        } catch {
          showToast('Network error while deleting record.');
          return;
        }
      }
      setRecords((prev) => prev.filter((r) => r.id !== id));
    },
    [token, showToast]
  );

  const handleClearAll = useCallback(async () => {
    if (token) {
      try {
        const res = await fetch('/api/inspections', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          showToast('Could not clear inspection history.');
          return;
        }
      } catch {
        showToast('Network error while clearing history.');
        return;
      }
    } else {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    }
    setRecords([]);
    showToast('Inspection history cleared.');
  }, [token, showToast]);

  const handleAuthSuccess = useCallback(
    async (authUser: AuthUser, authToken: string, syncGuestRecords: boolean) => {
      setUser(authUser);
      setToken(authToken);

      if (syncGuestRecords && records.length > 0) {
        try {
          const res = await fetch('/api/inspections/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ records }),
          });
          if (res.ok) {
            const data = await res.json();
            setRecords((data.records ?? []) as InspectionRecord[]);
            localStorage.removeItem(GUEST_STORAGE_KEY);
            showToast(`Signed in. Synced ${data.syncedCount} records to SQLite.`);
            handleNavigate('dashboard');
            return;
          }
        } catch {
          // Fall through to standard load
        }
      }

      const dbRecords = await fetchUserInspections(authToken);
      setRecords(dbRecords);
      showToast(`Welcome back, ${authUser.name}.`);
      handleNavigate('dashboard');
    },
    [records, fetchUserInspections, handleNavigate, showToast]
  );

  const handleLogout = useCallback(async () => {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    setUser(null);
    setToken(null);
    setRecords(loadGuestRecords());
    showToast('Signed out.');
    handleNavigate('home');
  }, [token, handleNavigate, showToast]);

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#111A14]">
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        user={user}
        onLogout={() => void handleLogout()}
        inspectionCount={records.length}
      />

      <main className="lg:pl-64 min-h-screen flex flex-col">
        <div className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
          {currentPage === 'home' && (
            <HomePage
              onNavigate={handleNavigate}
              onInspectSample={handleInspectSample}
              totalInspections={records.length}
            />
          )}

          {currentPage === 'detect' && (
            <DetectionPage
              token={token}
              onRecordCreated={handleRecordCreated}
              pendingSampleId={pendingSampleId}
              onClearPendingSample={() => setPendingSampleId(null)}
            />
          )}

          {currentPage === 'dashboard' && (
            <DashboardPage records={records} onNavigate={handleNavigate} />
          )}

          {currentPage === 'history' && (
            <HistoryPage
              records={records}
              onDelete={(id) => void handleDeleteRecord(id)}
              onClearAll={() => void handleClearAll()}
            />
          )}

          {currentPage === 'analytics' && (
            <AnalyticsPage records={records} onNavigate={handleNavigate} />
          )}

          {currentPage === 'reports' && <ReportsPage records={records} user={user} />}

          {currentPage === 'kit' && <ProjectKitPage />}

          {currentPage === 'auth' && (
            <AuthPage
              onAuthSuccess={handleAuthSuccess}
              guestRecordCount={user ? 0 : records.length}
            />
          )}
        </div>

        <footer className="border-t border-[#DDE4DE] bg-white/70 mt-auto">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6F8074]">
            <span>FreshVision AI · Fruit & Vegetable Freshness Detection</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('detect')}
                className="hover:text-[#111A14] cursor-pointer"
              >
                Inspect
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('reports')}
                className="hover:text-[#111A14] cursor-pointer"
              >
                Reports
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('kit')}
                className="hover:text-[#111A14] cursor-pointer"
              >
                Python Kit
              </button>
            </div>
          </div>
        </footer>
      </main>

      {/* Lightweight Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0E3D22] text-white text-xs font-medium shadow-lg panel-enter"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
