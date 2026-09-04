import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { BHCCrest } from './BHCCrest';
import { LogOut, BookOpen, Shield, Award } from 'lucide-react';

export const Navbar = () => {
  const { user, club, logout } = useContext(AuthContext);

  const getRoleBadge = (role) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return (
          <span className="bg-[#1e3a8a] text-amber-300 text-xs px-3 py-1.5 rounded-lg border border-[#d4af37] font-bold flex items-center gap-1.5 shadow">
            <Shield size={14} className="text-[#d4af37]" /> Super Admin Portal
          </span>
        );
      case 'COORDINATOR':
        return (
          <span className="bg-[#0f172a] text-amber-300 text-xs px-3 py-1.5 rounded-lg border border-[#d4af37] font-bold flex items-center gap-1.5 shadow">
            <Award size={14} className="text-[#d4af37]" /> Coordinator Portal
          </span>
        );
      case 'CLUB_ADMIN':
        return (
          <span className="bg-[#1e3a8a] text-white text-xs px-3 py-1.5 rounded-lg border border-[#d4af37] font-bold flex items-center gap-1.5 shadow">
            <BookOpen size={14} className="text-amber-300" /> Club Admin ({club ? club.club_code : 'Portal'})
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <header className="w-full bg-[#0B192E] text-white shadow-xl border-b-2 border-[#d4af37] sticky top-0 z-50">
      {/* Clean Main BHC Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row justify-between items-center gap-4">
        <BHCCrest variant="dark" />
        
        {user && (
          <div className="flex items-center gap-4">
            {getRoleBadge(user.role)}
            
            <div className="flex items-center gap-3 border-l border-white/20 pl-4">
              <span className="text-gray-200 text-xs font-medium hidden sm:inline">
                {user.full_name}
              </span>
              <button 
                onClick={logout}
                className="bg-[#1e293b] hover:bg-[#0f172a] text-amber-300 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-[#d4af37]/40 cursor-pointer transition-colors shadow-sm"
              >
                <LogOut size={13}/> Logout
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
