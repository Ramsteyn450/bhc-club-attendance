import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { 
  BarChart3, Users, FileText, CheckSquare, Shield, Award, LogOut, Layers, Settings, Activity 
} from 'lucide-react';

export const BHCSidebar = ({ activeTab, onTabChange, setActiveTab }) => {
  const { user, club, logout } = useContext(AuthContext);
  const role = user?.role || 'CLUB_ADMIN';

  // Support both onTabChange and setActiveTab prop names
  const handleTabClick = (tabId) => {
    if (onTabChange) onTabChange(tabId);
    else if (setActiveTab) setActiveTab(tabId);
  };

  // REQUIREMENT: EXACTLY FOUR MAIN PAGES FOR CLUB ADMIN
  const clubAdminNavItems = [
    { id: 'attendance', label: 'Attendance', icon: CheckSquare },
    { id: 'od_report', label: 'OD Report', icon: FileText },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 }
  ];

  const coordinatorNavItems = [
    { id: 'dashboard', label: '32 Clubs Overview', icon: Layers },
    { id: 'od_reports', label: 'Received OD Reports', icon: FileText },
    { id: 'analytics', label: 'Institutional Analytics', icon: BarChart3 },
    { id: 'corrections', label: 'Correction Requests', icon: Activity }
  ];

  // SUPER ADMIN = SYSTEM ADMINISTRATION ONLY (NO PROGRAM CREATION)
  const superAdminNavItems = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'clubs', label: 'Manage Clubs (32)', icon: Layers },
    { id: 'users', label: 'Users & Admins', icon: Users },
    { id: 'students', label: 'Students Directory', icon: Users },
    { id: 'reports', label: 'System Reports', icon: FileText },
    { id: 'audit', label: 'Activity Audit Logs', icon: Shield }
  ];

  const navItems = role === 'SUPER_ADMIN' ? superAdminNavItems :
                   role === 'COORDINATOR' ? coordinatorNavItems :
                   clubAdminNavItems;

  return (
    <aside className="w-64 bg-[#0B132B] text-slate-200 min-h-screen flex flex-col justify-between border-r border-[#1C2C4C] shadow-2xl flex-shrink-0">
      <div className="p-4 space-y-6">
        
        {/* Header Institution Emblem Banner */}
        <div className="flex items-center gap-3 bg-[#111C35] p-3 rounded-2xl border border-[#23355D]">
          <img 
            src="/bhc_official_logo.png" 
            alt="BHC Crest Emblem" 
            className="h-10 w-auto object-contain drop-shadow"
          />
          <div>
            <h1 className="text-xs font-serif font-bold text-white leading-tight">BISHOP HEBER COLLEGE</h1>
            <p className="text-[9px] font-semibold text-[#D4AF37] tracking-wider uppercase">Tiruchirappalli</p>
          </div>
        </div>

        {/* User Profile Card */}
        <div className="bg-[#162345] p-3 rounded-xl border border-[#23355D] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-purple-300 uppercase tracking-widest">
              {role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : role === 'COORDINATOR' ? 'COORDINATOR' : 'CLUB ADMIN'}
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          </div>
          <p className="text-xs font-bold text-white truncate">{user?.full_name || 'Ramachandran G'}</p>
          <p className="text-[10px] text-cyan-300 font-mono font-semibold truncate">
            {role === 'CLUB_ADMIN' ? (club?.name || `Club ${user?.club_id < 10 ? '0' + user?.club_id : user?.club_id || '01'}`) : user?.email}
          </p>
        </div>

        {/* Navigation Section Header */}
        <div className="space-y-1">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-2">
            {role === 'CLUB_ADMIN' ? 'CLUB MANAGEMENT (4 PAGES)' : 'INSTITUTIONAL NAVIGATION'}
          </p>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const normalizedActive =
                (activeTab === 'od-report' && item.id === 'od_report') ||
                (activeTab === 'od-reports' && item.id === 'od_reports') ||
                activeTab === item.id;
              
              return (
                <button
                  key={item.id}
                  onClick={() => handleTabClick(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    normalizedActive 
                      ? 'bg-[#7C3AED] text-white shadow-lg border border-purple-400 font-extrabold' 
                      : 'text-slate-300 hover:bg-[#162345] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon size={16} className={normalizedActive ? 'text-white' : 'text-slate-400'} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`text-[9px] px-2 py-0.5 rounded font-mono font-bold ${
                      normalizedActive ? 'bg-purple-950 text-purple-200' : 'bg-[#162345] text-cyan-300 border border-cyan-800'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Logout Action Footer */}
      <div className="p-4 border-t border-[#1C2C4C] bg-[#0D162B]">
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 py-2.5 bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-800 font-bold text-xs rounded-xl shadow transition-colors cursor-pointer"
        >
          <LogOut size={15} /> Sign Out
        </button>
      </div>
    </aside>
  );
};
