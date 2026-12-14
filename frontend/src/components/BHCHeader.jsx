import React, { useContext, useState, useEffect, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';
import { 
  Search, ShieldCheck, Bell, CheckCircle2, XCircle, AlertCircle, FileText, Check, Clock, Download, Printer, KeyRound
} from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const BHCHeader = ({ title = "Dashboard", onOpenODReport }) => {
  const { user } = useContext(AuthContext);
  const { showToast } = useToast();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetModalTarget, setResetModalTarget] = useState(null);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const dropdownRef = useRef(null);

  // Initial fetch and polling every 25 seconds
  useEffect(() => {
    fetchUnreadCount();

    const interval = setInterval(() => {
      fetchUnreadCount();
    }, 25000);

    return () => clearInterval(interval);
  }, [user]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isDropdownOpen]);

  const fetchUnreadCount = async () => {
    if (!user) return;
    try {
      const res = await api.getUnreadNotificationCount();
      if (res && typeof res.unread_count === 'number') {
        setUnreadCount(res.unread_count);
      }
    } catch (e) {
      console.warn('Failed to fetch unread notification count', e);
    }
  };

  const fetchFullNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      if (res && res.notifications) {
        setNotifications(res.notifications);
        setUnreadCount(res.unread_count || 0);
      }
    } catch (e) {
      console.warn('Failed to fetch notifications', e);
    } finally {
      setLoading(false);
    }
  };

  const toggleDropdown = () => {
    if (!isDropdownOpen) {
      fetchFullNotifications();
    }
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleMarkAsRead = async (notifId, e) => {
    if (e) e.stopPropagation();
    try {
      await api.markNotificationRead(notifId);
      setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, is_read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.warn('Failed to mark notification as read', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('Failed to mark all notifications as read', err);
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'CORRECTION_APPROVED':
        return <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />;
      case 'CORRECTION_REJECTED':
        return <XCircle size={16} className="text-rose-400 shrink-0" />;
      case 'CORRECTION_REQUESTED':
        return <AlertCircle size={16} className="text-amber-400 shrink-0" />;
      case 'OD_DISPATCHED':
        return <FileText size={16} className="text-cyan-400 shrink-0" />;
      case 'PASSWORD_RESET_REQUEST':
        return <KeyRound size={16} className="text-amber-400 shrink-0" />;
      default:
        return <Bell size={16} className="text-purple-400 shrink-0" />;
    }
  };

  const extractTargetUserId = (msg) => {
    const m = String(msg || '').match(/\[ID #(\d+)\]/);
    return m ? parseInt(m[1], 10) : null;
  };

  const handleConfirmResetPassword = async (e) => {
    e.preventDefault();
    if (!resetModalTarget?.userId) return;
    setResetSubmitting(true);
    try {
      const res = await api.resetUserPassword(resetModalTarget.userId, {
        mode: 'manual',
        new_password: newResetPassword.trim(),
        confirm_password: newResetPassword.trim()
      });
      if (resetModalTarget.notifId) {
        await handleMarkAsRead(resetModalTarget.notifId);
      }
      showToast(res.message || 'Password reset successfully.', 'success', 4000);
      setResetModalTarget(null);
      setNewResetPassword('');
    } catch (err) {
      showToast(err.message || 'Failed to reset password.', 'error', 4000);
    } finally {
      setResetSubmitting(false);
    }
  };

  const formatRelativeTime = (timestamp) => {
    if (!timestamp) return 'Just now';
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <header className="bg-[#111C35] border-b border-[#23355D] py-3 px-6 flex justify-between items-center text-slate-200 sticky top-0 z-40 shadow-lg">
      <div className="flex items-center gap-3">
        <h1 className="text-base font-serif font-bold text-white tracking-wide flex items-center gap-2">
          <ShieldCheck size={18} className="text-[#8B5CF6]" />
          {title}
        </h1>
      </div>

      {/* Global ERP Header Tools & User Profile Avatar */}
      <div className="flex items-center gap-3 md:gap-4 text-xs">
        {/* Search Bar */}
        <div className="relative hidden md:block">
          <input 
            type="text" 
            placeholder="Search roll no, club, event..."
            className="bg-[#162345] text-slate-200 placeholder-slate-400 pl-8 pr-3 py-1.5 rounded-lg border border-[#23355D] text-xs focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
          />
          <Search size={14} className="absolute left-2.5 top-2 text-slate-400" />
        </div>

        {/* Real In-App Notification Bell */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={toggleDropdown}
            title={unreadCount > 0 ? `${unreadCount} Unread Notifications` : "Notifications"}
            className={`relative p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center ${
              isDropdownOpen 
                ? 'bg-[#23355D] border-purple-500 text-purple-300' 
                : 'bg-[#162345] border-[#23355D] text-slate-300 hover:text-white hover:border-slate-500'
            }`}
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white font-bold text-[10px] min-w-[18px] h-[18px] flex items-center justify-center px-1 rounded-full border-2 border-[#111C35] shadow-md animate-pulse">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Notification Dropdown Panel */}
          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#111C35] border border-[#23355D] rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
              {/* Header */}
              <div className="p-3.5 bg-[#162345] border-b border-[#23355D] flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <h3 className="font-serif font-bold text-white text-sm">Notifications</h3>
                  {unreadCount > 0 && (
                    <span className="bg-purple-950 text-purple-300 border border-purple-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Check size={13} /> Mark all read
                  </button>
                )}
              </div>

              {/* Notification List */}
              <div className="max-h-[380px] overflow-y-auto divide-y divide-[#23355D]">
                {loading ? (
                  <div className="p-6 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
                    Loading notifications...
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 space-y-2">
                    <Bell size={24} className="mx-auto text-slate-500 opacity-50" />
                    <p className="text-xs font-semibold">No notifications yet.</p>
                    <p className="text-[10px] text-slate-500">You're all caught up with attendance and program updates.</p>
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => !notif.is_read && handleMarkAsRead(notif.id)}
                      className={`p-3.5 transition-colors cursor-pointer text-xs space-y-1.5 ${
                        !notif.is_read 
                          ? 'bg-purple-950/30 hover:bg-purple-950/50 border-l-2 border-[#7C3AED]' 
                          : 'bg-transparent hover:bg-[#162345] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {getNotificationIcon(notif.type)}
                          <span className={`font-bold truncate ${!notif.is_read ? 'text-white' : 'text-slate-300'}`}>
                            {notif.title}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 whitespace-nowrap flex items-center gap-1 shrink-0">
                          <Clock size={10} />
                          {formatRelativeTime(notif.created_at)}
                        </span>
                      </div>

                      <p className="text-slate-300 text-[11px] leading-relaxed pl-6">
                        {notif.message}
                      </p>

                      <div className="pl-6 flex flex-wrap items-center gap-2 pt-0.5">
                        {notif.club_name && (
                          <span className="bg-[#0D162B] text-amber-300 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded border border-[#23355D]">
                            {notif.club_name}
                          </span>
                        )}
                        {notif.program_title && (
                          <span className="bg-[#0D162B] text-cyan-300 text-[9px] font-semibold px-1.5 py-0.5 rounded border border-[#23355D] truncate max-w-[140px]">
                            {notif.program_title}
                          </span>
                        )}
                        {notif.type === 'OD_DISPATCHED' && notif.program_id && (
                          <div className="w-full flex items-center gap-2 pt-1.5">
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  if (!notif.is_read) handleMarkAsRead(notif.id);
                                  await api.downloadOfficialODPDF(notif.program_id, `BHC_OD_Report_${notif.program_id}.pdf`);
                                } catch (err) {
                                  console.warn('PDF download failed', err);
                                }
                              }}
                              className="bg-[#7C3AED] hover:bg-purple-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer shadow"
                            >
                              <Download size={11} /> Download PDF
                            </button>
                            {user?.role === 'COORDINATOR' && onOpenODReport && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!notif.is_read) handleMarkAsRead(notif.id);
                                  setIsDropdownOpen(false);
                                  onOpenODReport(notif.program_id);
                                }}
                                className="bg-emerald-800 hover:bg-emerald-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer shadow"
                              >
                                <Printer size={11} /> View & Print
                              </button>
                            )}
                          </div>
                        )}
                        {notif.type === 'PASSWORD_RESET_REQUEST' && user?.role === 'SUPER_ADMIN' && extractTargetUserId(notif.message) && (
                          <div className="w-full flex items-center gap-2 pt-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const targetId = extractTargetUserId(notif.message);
                                setIsDropdownOpen(false);
                                setNewResetPassword('');
                                setResetModalTarget({
                                  userId: targetId,
                                  notifId: notif.id,
                                  message: notif.message
                                });
                              }}
                              className="bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer shadow"
                            >
                              <KeyRound size={11} /> Reset Password
                            </button>
                          </div>
                        )}
                        {!notif.is_read && (
                          <button
                            onClick={(e) => handleMarkAsRead(notif.id, e)}
                            className="ml-auto text-[10px] text-purple-300 hover:text-purple-200 font-semibold cursor-pointer"
                          >
                            Mark as read
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Info Badge */}
        {user && (
          <div className="flex items-center gap-2.5 bg-[#162345] px-3 py-1.5 rounded-xl border border-[#23355D]">
            <div className="w-7 h-7 rounded-full bg-[#7C3AED] text-white font-bold text-xs flex items-center justify-center border border-purple-400 shadow">
              {user.full_name ? user.full_name.charAt(0) : 'U'}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-bold text-white leading-none">{user.full_name}</p>
              <p className="text-[9px] text-[#06B6D4] font-semibold mt-0.5 uppercase tracking-wider">{user.role.replace('_', ' ')}</p>
            </div>
          </div>
        )}
      </div>

      {/* Super Admin Password Reset Modal (from Notification) */}
      {resetModalTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED] space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <KeyRound size={18} className="text-amber-400" /> Reset User Password
              </h3>
              <button onClick={() => setResetModalTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-300 bg-[#0D162B] p-3 rounded-xl border border-[#23355D]">
              {resetModalTarget.message}
            </p>
            <form onSubmit={handleConfirmResetPassword} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Temporary Password (min 8 chars, A-Z, a-z, 0-9, symbol) *</label>
                <input
                  type="text"
                  required
                  minLength={8}
                  value={newResetPassword}
                  onChange={(e) => setNewResetPassword(e.target.value)}
                  placeholder="Enter strong temporary password"
                  className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-mono font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                <button
                  type="button"
                  onClick={() => setResetModalTarget(null)}
                  className="px-3.5 py-2 bg-[#162345] hover:bg-[#1E293B] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="px-4 py-2 bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl border border-purple-400 cursor-pointer shadow"
                >
                  {resetSubmitting ? 'Resetting...' : 'Set New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
