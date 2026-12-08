import React, { useState, useContext, useEffect } from 'react';
import { AuthContext } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { BHCSidebar } from './components/BHCSidebar';
import { BHCHeader } from './components/BHCHeader';
import { Login } from './pages/Login';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { ClubAdminDashboard } from './pages/ClubAdminDashboard';
import { CoordinatorDashboard } from './pages/CoordinatorDashboard';
import { BHCSplashScreen } from './components/BHCSplashScreen';

function AppContent() {
  const { user, loading } = useContext(AuthContext);
  const { clearToasts } = useToast();
  const [showSplash, setShowSplash] = useState(true);

  // Read initial tab from window URL path or fallback
  const getInitialTab = (role) => {
    const path = window.location.pathname.replace('/', '').toLowerCase();
    if (role === 'CLUB_ADMIN') {
      if (['attendance', 'od-report', 'od_report', 'members', 'analytics'].includes(path)) {
        return path === 'od-report' ? 'od_report' : path;
      }
      return 'attendance';
    }
    if (role === 'SUPER_ADMIN') {
      if (['clubs', 'users', 'students', 'reports', 'system-reports', 'audit', 'audit-logs'].includes(path)) {
        if (path === 'system-reports') return 'reports';
        if (path === 'audit-logs') return 'audit';
        return path;
      }
      return 'dashboard';
    }
    if (role === 'COORDINATOR') {
      if (['analytics', 'corrections', 'od_reports', 'od-reports'].includes(path)) {
        return path === 'od-reports' ? 'od_reports' : path;
      }
      return 'dashboard';
    }
    return 'dashboard';
  };

  const [activeTab, setActiveTab] = useState('attendance');
  const [notifODEventId, setNotifODEventId] = useState(null);

  useEffect(() => {
    if (user) {
      const defaultTab = getInitialTab(user.role);
      setActiveTab(defaultTab);
    }
  }, [user]);

  const handleTabChange = (tabId) => {
    // Dismiss any temporary toast from the previous tab immediately
    clearToasts();
    setActiveTab(tabId);
    // Push URL state for clean navigation
    const path = tabId === 'od_report' ? '/od-report' : 
                 tabId === 'od_reports' ? '/od-reports' :
                 tabId === 'reports' ? '/system-reports' :
                 tabId === 'audit' ? '/audit-logs' : `/${tabId}`;
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
  };

  const handleOpenODFromNotification = (programId) => {
    setNotifODEventId(programId);
    handleTabChange('od_reports');
  };

  if (loading) {
    return <BHCSplashScreen duration={1800} onComplete={() => setShowSplash(false)} />;
  }

  return (
    <>
      {showSplash && (
        <BHCSplashScreen 
          duration={1200} 
          onComplete={() => setShowSplash(false)} 
        />
      )}

      {!user ? (
        <div className="min-h-screen bg-[#090D16]">
          <Login />
        </div>
      ) : (
        <div className="min-h-screen flex bg-[#090D16] text-slate-100 font-sans">
          {/* Dark BHC ERP Left Sidebar Navigation */}
          <BHCSidebar activeTab={activeTab} onTabChange={handleTabChange} setActiveTab={handleTabChange} />

          {/* Right Main ERP Dashboard Workspace Area */}
          <div className="flex-grow flex flex-col min-w-0 bg-[#090D16] min-h-screen">
            <BHCHeader
              onOpenODReport={handleOpenODFromNotification}
              title={
                activeTab === 'attendance' ? 'Manual Attendance Management' :
                (activeTab === 'od_report' || activeTab === 'od-report') ? 'Official OD Reports & Recommendation' :
                (activeTab === 'od_reports' || activeTab === 'od-reports') ? 'Received OD Reports & Print Center' :
                activeTab === 'members' ? 'Enrolled Student Roster' :
                activeTab === 'analytics' ? 'Visual Institutional Analytics' :
                activeTab === 'reports' ? 'Institutional System Reports & Metrics' :
                activeTab === 'users' ? 'User Accounts & Administrators Roster' :
                activeTab === 'clubs' ? '32 Extension Clubs Governance' :
                activeTab === 'students' ? 'Global Students Directory' :
                activeTab === 'audit' ? 'Activity Audit Logs' :
                activeTab === 'dashboard' ? 'Institutional Governance Overview' : 'ERP Workspace'
              }
            />

            <main className="flex-grow p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
              {user.role === 'SUPER_ADMIN' && <SuperAdminDashboard activeTab={activeTab} />}
              {user.role === 'CLUB_ADMIN' && <ClubAdminDashboard activeTab={activeTab} />}
              {user.role === 'COORDINATOR' && (
                <CoordinatorDashboard
                  activeTab={activeTab}
                  initialODEventId={notifODEventId}
                  onClearInitialODEvent={() => setNotifODEventId(null)}
                />
              )}
            </main>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
