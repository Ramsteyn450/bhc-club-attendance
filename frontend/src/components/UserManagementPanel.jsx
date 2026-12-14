import React, { useState, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  Users, Search, Plus, Edit, KeyRound, ArrowRightLeft, Power, Eye, Upload,
  Download, X, CheckCircle, AlertCircle, Shield, Clock, Copy, Check, Loader2
} from 'lucide-react';

export const UserManagementPanel = ({ users = [], clubs = [], onRefresh }) => {
  const { user: currentUser } = useContext(AuthContext);
  const { showToast } = useToast();

  // Search & Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [clubFilter, setClubFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');

  // Active modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editConfirmPending, setEditConfirmPending] = useState(false);
  const [transferTarget, setTransferTarget] = useState(null);
  const [transferNewClubId, setTransferNewClubId] = useState('');
  const [statusTarget, setStatusTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailLogs, setDetailLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Add User form
  const emptyAddForm = {
    full_name: '',
    user_code: '',
    email: '',
    phone: '',
    role: 'CLUB_ADMIN',
    club_id: clubs[0]?.id || 1,
    auto_generate_password: true,
    password: '',
    confirm_password: '',
    must_change_password: true,
    send_invite: false
  };
  const [addForm, setAddForm] = useState(emptyAddForm);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [oneTimeSecret, setOneTimeSecret] = useState(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Edit User form
  const [editForm, setEditForm] = useState(null);

  // Reset Password form
  const [resetMode, setResetMode] = useState('auto');
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetConfirmVal, setResetConfirmVal] = useState('');
  const [resetSendEmail, setResetSendEmail] = useState(false);

  // Bulk Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);

  const clubMap = new Map(clubs.map(c => [String(c.id), c]));

  const filteredUsers = users.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    const matchSearch = !q ||
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.user_code || '').toLowerCase().includes(q) ||
      `#${u.id}`.includes(q);
    const matchRole = !roleFilter || u.role === roleFilter;
    const matchClub = !clubFilter || String(u.club_id || '') === String(clubFilter);
    const state = u.account_state || (u.is_active ? 'ACTIVE' : 'DEACTIVATED');
    const matchState = !stateFilter || state === stateFilter;
    return matchSearch && matchRole && matchClub && matchState;
  });

  const handleCopyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      showToast('Copy failed. Please select and copy manually.', 'warning', 2500);
    }
  };

  // --- ADD USER ---
  const openAddUserModal = () => {
    setFormError('');
    setOneTimeSecret(null);
    setAddForm({ ...emptyAddForm, club_id: clubs[0]?.id || 1 });
    setShowAddModal(true);
  };

  const handleAddUserSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (addForm.role === 'CLUB_ADMIN' && !addForm.club_id) {
      setFormError('Club Admins must be assigned to a valid club.');
      return;
    }
    if (!addForm.auto_generate_password && addForm.password !== addForm.confirm_password) {
      setFormError('Password and confirmation password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        full_name: addForm.full_name.trim(),
        user_code: addForm.user_code.trim().toUpperCase(),
        email: addForm.email.trim().toLowerCase(),
        phone: addForm.phone.trim(),
        role: addForm.role,
        club_id: addForm.role === 'CLUB_ADMIN' ? Number(addForm.club_id) : null,
        auto_generate_password: addForm.auto_generate_password,
        password: addForm.auto_generate_password ? undefined : addForm.password,
        confirm_password: addForm.auto_generate_password ? undefined : addForm.confirm_password,
        must_change_password: addForm.must_change_password,
        send_invite: addForm.send_invite
      };
      const res = await api.createUser(payload);
      showToast(res.message || 'User created successfully.', 'success', 3500);
      await onRefresh();
      if (res.temporary_password) {
        setOneTimeSecret({
          title: `Account Created: ${res.user.full_name}`,
          email: res.user.email,
          user_code: res.user.user_code,
          temp_password: res.temporary_password
        });
      } else {
        setShowAddModal(false);
      }
    } catch (err) {
      setFormError(err.message || 'Failed to create user account.');
    } finally {
      setSubmitting(false);
    }
  };

  // --- EDIT USER ---
  const openEditUserModal = (u) => {
    setFormError('');
    setEditConfirmPending(false);
    setEditTarget(u);
    setEditForm({
      full_name: u.full_name || '',
      user_code: u.user_code || `USR-${String(u.id).padStart(3, '0')}`,
      email: u.email || '',
      phone: u.phone || '',
      role: u.role || 'CLUB_ADMIN',
      club_id: u.role === 'CLUB_ADMIN' ? (u.club_id || clubs[0]?.id || 1) : ''
    });
  };

  const hasSensitiveEditChange = () => {
    if (!editTarget || !editForm) return false;
    const oldClub = editTarget.club_id ? String(editTarget.club_id) : '';
    const newClub = editForm.role === 'CLUB_ADMIN' && editForm.club_id ? String(editForm.club_id) : '';
    return editTarget.role !== editForm.role || oldClub !== newClub;
  };

  const handleEditUserSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (editForm.role === 'CLUB_ADMIN' && !editForm.club_id) {
      setFormError('Club Admins must be assigned to a valid club.');
      return;
    }

    if (hasSensitiveEditChange() && !editConfirmPending) {
      setEditConfirmPending(true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.updateUser(editTarget.id, {
        full_name: editForm.full_name.trim(),
        user_code: editForm.user_code.trim().toUpperCase(),
        email: editForm.email.trim().toLowerCase(),
        phone: editForm.phone.trim(),
        role: editForm.role,
        club_id: editForm.role === 'CLUB_ADMIN' ? Number(editForm.club_id) : null
      });
      showToast(res.message || 'User account updated successfully.', 'success', 3500);
      setEditTarget(null);
      setEditForm(null);
      setEditConfirmPending(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Failed to update user account.');
      setEditConfirmPending(false);
    } finally {
      setSubmitting(false);
    }
  };

  // --- TRANSFER CLUB ---
  const openTransferModal = (u) => {
    setFormError('');
    const otherClub = clubs.find(c => String(c.id) !== String(u.club_id));
    setTransferTarget(u);
    setTransferNewClubId(otherClub ? String(otherClub.id) : String(u.club_id || ''));
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const res = await api.transferUserClub(transferTarget.id, Number(transferNewClubId));
      showToast(res.message || 'Club Admin transferred successfully.', 'success', 3500);
      setTransferTarget(null);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Failed to transfer Club Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  // --- ACTIVATE / DEACTIVATE ---
  const handleStatusConfirm = async () => {
    if (!statusTarget) return;
    setFormError('');
    setSubmitting(true);
    const currentState = statusTarget.account_state || (statusTarget.is_active ? 'ACTIVE' : 'DEACTIVATED');
    const nextState = currentState === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE';
    try {
      const res = await api.setUserAccountStatus(statusTarget.id, nextState);
      showToast(res.message || `Account set to ${nextState}.`, 'success', 3500);
      setStatusTarget(null);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Failed to update account state.');
    } finally {
      setSubmitting(false);
    }
  };

  // --- RESET PASSWORD ---
  const openResetModal = (u) => {
    setFormError('');
    setOneTimeSecret(null);
    setResetTarget(u);
    setResetMode('auto');
    setResetPasswordVal('');
    setResetConfirmVal('');
    setResetSendEmail(false);
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (resetMode === 'manual' && resetPasswordVal !== resetConfirmVal) {
      setFormError('Temporary password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = resetMode === 'auto'
        ? { mode: 'auto', send_email: resetSendEmail }
        : { mode: 'manual', new_password: resetPasswordVal, confirm_password: resetConfirmVal, send_email: resetSendEmail };

      const res = await api.resetUserPassword(resetTarget.id, payload);
      showToast(res.message || 'Password reset initiated.', 'success', 3500);
      await onRefresh();
      if (res.temporary_password) {
        setOneTimeSecret({
          title: `Temporary Password Issued for ${resetTarget.full_name}`,
          email: resetTarget.email,
          user_code: resetTarget.user_code,
          temp_password: res.temporary_password
        });
      } else {
        setResetTarget(null);
      }
    } catch (err) {
      setFormError(err.message || 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  // --- DETAILS & ACTIVITY HISTORY ---
  const openDetailsModal = async (u) => {
    setDetailTarget(u);
    setDetailLogs([]);
    setLoadingLogs(true);
    try {
      const res = await api.getUserActivityHistory(u.id);
      if (res.user) setDetailTarget(res.user);
      setDetailLogs(res.logs || []);
    } catch (err) {
      showToast(err.message || 'Unable to load activity history.', 'error', 3000);
    } finally {
      setLoadingLogs(false);
    }
  };

  // --- BULK IMPORT ---
  const openImportModal = () => {
    setFormError('');
    setImportPreview(null);
    setImportResult(null);
    setShowImportModal(true);
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setImportPreview(null);
    setImportResult(null);
    setImporting(true);
    try {
      const preview = await api.previewUsersImport(file);
      setImportPreview(preview);
    } catch (err) {
      setFormError(err.message || 'Failed to parse uploaded file.');
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.rows) return;
    const validRows = importPreview.rows.filter(r => r.status === 'VALID');
    if (validRows.length === 0) {
      setFormError('No valid rows available to import.');
      return;
    }
    setFormError('');
    setImporting(true);
    try {
      const res = await api.confirmUsersImport(validRows);
      setImportResult(res);
      showToast(res.message || 'Bulk user import completed.', 'success', 4000);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Failed to import users.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-5 space-y-5">
      {/* Header & Action Buttons */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-[#23355D] pb-4">
        <div>
          <h3 className="font-serif font-bold text-white text-base flex items-center gap-2">
            <Users className="text-[#8B5CF6]" size={20} /> User & Account Management ({filteredUsers.length} / {users.length} Accounts)
          </h3>
          <p className="text-xs text-slate-400">
            Manage Super Admin, Coordinators, and Club Admins with bcrypt security, session revocation, club transfers, and bulk Excel onboarding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openImportModal}
            className="bg-[#162345] hover:bg-[#1E293B] text-cyan-300 border border-cyan-700/60 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Upload size={14} /> Bulk Excel Import
          </button>
          <button
            onClick={openAddUserModal}
            className="bg-[#7C3AED] hover:bg-purple-700 text-white border border-purple-400 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Plus size={14} /> Add User
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#162345] p-3.5 rounded-xl border border-[#23355D]">
        <div className="relative lg:col-span-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Name, Email, or User ID..."
            className="w-full bg-[#0D162B] text-slate-200 placeholder-slate-400 pl-8 pr-3 py-2 rounded-xl border border-[#23355D] text-xs"
          />
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="bg-[#0D162B] text-slate-200 border border-[#23355D] px-3 py-2 rounded-xl text-xs font-semibold"
        >
          <option value="">All Roles</option>
          <option value="CLUB_ADMIN">CLUB_ADMIN</option>
          <option value="COORDINATOR">COORDINATOR</option>
          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
        </select>

        <select
          value={clubFilter}
          onChange={(e) => setClubFilter(e.target.value)}
          className="bg-[#0D162B] text-slate-200 border border-[#23355D] px-3 py-2 rounded-xl text-xs font-semibold"
        >
          <option value="">All Assigned Clubs</option>
          {clubs.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.club_code})</option>
          ))}
        </select>

        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="bg-[#0D162B] text-slate-200 border border-[#23355D] px-3 py-2 rounded-xl text-xs font-semibold"
        >
          <option value="">All Account States</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="DEACTIVATED">DEACTIVATED</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-[#162345] text-slate-200 font-bold border-b border-[#23355D]">
            <tr>
              <th className="p-3">Full Name</th>
              <th className="p-3">User ID</th>
              <th className="p-3">Email</th>
              <th className="p-3">Phone Number</th>
              <th className="p-3">Role</th>
              <th className="p-3">Assigned Club</th>
              <th className="p-3 text-center">Account State</th>
              <th className="p-3">Created Date</th>
              <th className="p-3 text-center">Account Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#23355D]">
            {filteredUsers.map((u) => {
              const state = u.account_state || (u.is_active ? 'ACTIVE' : 'DEACTIVATED');
              const isSelf = currentUser && Number(currentUser.id) === Number(u.id);
              const assignmentText = u.role === 'CLUB_ADMIN'
                ? (u.club_name || clubMap.get(String(u.club_id))?.name || `Club ${u.club_id}`)
                : u.role === 'COORDINATOR'
                ? 'All 32 Clubs (Institutional)'
                : 'System Governance';

              return (
                <tr key={u.id} className="hover:bg-[#162345] transition-colors">
                  <td className="p-3 font-bold text-white">
                    {u.full_name}
                    {u.must_change_password && (
                      <span className="block text-[9px] font-semibold text-amber-300 mt-0.5">
                        Temp password change pending
                      </span>
                    )}
                  </td>
                  <td className="p-3 font-mono text-amber-300 font-bold whitespace-nowrap">
                    {u.user_code || `USR-${String(u.id).padStart(3, '0')}`}
                    <span className="block text-[10px] text-slate-400 font-normal">#{u.id}</span>
                  </td>
                  <td className="p-3 font-mono text-cyan-300">{u.email}</td>
                  <td className="p-3 font-mono text-slate-300 whitespace-nowrap">{u.phone || '—'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                      u.role === 'SUPER_ADMIN'
                        ? 'bg-purple-950 text-purple-200 border-purple-600'
                        : u.role === 'COORDINATOR'
                        ? 'bg-cyan-950 text-cyan-200 border-cyan-700'
                        : 'bg-[#0D162B] text-slate-200 border-[#23355D]'
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="p-3 font-medium text-slate-300">{assignmentText}</td>
                  <td className="p-3 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      state === 'ACTIVE'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                        : 'bg-rose-950/80 text-rose-300 border-rose-700'
                    }`}>
                      {state}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {u.created_at ? u.created_at.split(' ')[0] : '—'}
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => openDetailsModal(u)}
                        title="View Details & Activity History"
                        className="p-1.5 bg-[#0D162B] hover:bg-[#1E293B] text-cyan-300 border border-[#23355D] rounded-lg cursor-pointer"
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        onClick={() => openEditUserModal(u)}
                        title="Edit User Details"
                        className="p-1.5 bg-[#7C3AED] hover:bg-purple-700 text-white border border-purple-400 rounded-lg cursor-pointer"
                      >
                        <Edit size={13} />
                      </button>
                      {u.role === 'CLUB_ADMIN' && (
                        <button
                          onClick={() => openTransferModal(u)}
                          title="Transfer Club Assignment"
                          className="p-1.5 bg-[#0D162B] hover:bg-[#1E293B] text-amber-300 border border-amber-700/60 rounded-lg cursor-pointer"
                        >
                          <ArrowRightLeft size={13} />
                        </button>
                      )}
                      <button
                        onClick={() => openResetModal(u)}
                        title="Initiate Secure Password Reset"
                        className="p-1.5 bg-[#0D162B] hover:bg-[#1E293B] text-purple-300 border border-purple-700/60 rounded-lg cursor-pointer"
                      >
                        <KeyRound size={13} />
                      </button>
                      <button
                        onClick={() => { setFormError(''); setStatusTarget(u); }}
                        disabled={isSelf}
                        title={isSelf ? 'Cannot deactivate active self account' : (state === 'ACTIVE' ? 'Deactivate Account' : 'Activate Account')}
                        className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          state === 'ACTIVE'
                            ? 'bg-rose-950/70 hover:bg-rose-900 text-rose-300 border-rose-700'
                            : 'bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border-emerald-700'
                        }`}
                      >
                        <Power size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredUsers.length === 0 && (
              <tr>
                <td colSpan="9" className="p-8 text-center text-slate-400">
                  No user accounts match the current search and filter criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 1. ADD USER MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#111C35] max-w-lg w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED] space-y-4 my-6">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <Plus size={18} className="text-purple-400" /> Add Institutional User Account
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {oneTimeSecret ? (
              <div className="space-y-4 text-xs">
                <div className="p-4 bg-emerald-950/50 border border-emerald-700 rounded-xl space-y-2">
                  <p className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle size={15} /> {oneTimeSecret.title}
                  </p>
                  <p className="text-slate-300">User ID: <strong className="font-mono text-amber-300">{oneTimeSecret.user_code}</strong></p>
                  <p className="text-slate-300">Email: <strong className="font-mono text-cyan-300">{oneTimeSecret.email}</strong></p>
                  <div className="bg-[#0D162B] p-3 rounded-lg border border-[#23355D] flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] text-slate-400 block">ONE-TIME TEMPORARY PASSWORD</span>
                      <code className="text-sm font-mono font-bold text-white">{oneTimeSecret.temp_password}</code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText(oneTimeSecret.temp_password)}
                      className="px-3 py-1.5 bg-[#7C3AED] text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedSecret ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                    </button>
                  </div>
                  <p className="text-[11px] text-amber-300">
                    Share this temporary password securely. It is hashed with bcrypt and cannot be retrieved again. The user must change it on first login.
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => setShowAddModal(false)}
                    className="px-5 py-2 bg-[#7C3AED] text-white font-bold rounded-xl cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAddUserSubmit} className="space-y-3.5 text-xs">
                {formError && (
                  <div className="p-3 bg-rose-950/80 border border-rose-600 text-rose-200 rounded-xl flex items-center gap-2 font-semibold">
                    <AlertCircle size={15} className="shrink-0" /> {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={addForm.full_name}
                      onChange={(e) => setAddForm({ ...addForm, full_name: e.target.value })}
                      placeholder="e.g. Dr. R. Kavitha"
                      className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">User ID *</label>
                    <input
                      type="text"
                      required
                      value={addForm.user_code}
                      onChange={(e) => setAddForm({ ...addForm, user_code: e.target.value.toUpperCase() })}
                      placeholder="e.g. CLUB-01-ADM2"
                      className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-amber-300 font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Email *</label>
                    <input
                      type="email"
                      required
                      value={addForm.email}
                      onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                      placeholder="name@bhc.edu.in"
                      className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-cyan-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Phone Number *</label>
                    <input
                      type="text"
                      required
                      value={addForm.phone}
                      onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                      placeholder="e.g. 9842400100"
                      className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Role *</label>
                    <select
                      value={addForm.role}
                      onChange={(e) => {
                        const r = e.target.value;
                        setAddForm({
                          ...addForm,
                          role: r,
                          club_id: r === 'CLUB_ADMIN' ? (addForm.club_id || clubs[0]?.id || 1) : ''
                        });
                      }}
                      className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-purple-300 font-bold"
                    >
                      <option value="CLUB_ADMIN">CLUB_ADMIN</option>
                      <option value="COORDINATOR">COORDINATOR</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">
                      Assigned Club {addForm.role === 'CLUB_ADMIN' ? '*' : '(Not Applicable)'}
                    </label>
                    <select
                      disabled={addForm.role !== 'CLUB_ADMIN'}
                      required={addForm.role === 'CLUB_ADMIN'}
                      value={addForm.role === 'CLUB_ADMIN' ? addForm.club_id : ''}
                      onChange={(e) => setAddForm({ ...addForm, club_id: e.target.value })}
                      className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-semibold disabled:opacity-40"
                    >
                      {addForm.role !== 'CLUB_ADMIN' ? (
                        <option value="">No club-specific restriction</option>
                      ) : (
                        clubs.map((c) => (
                          <option key={c.id} value={c.id}>{c.name} ({c.club_code})</option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div className="bg-[#0D162B] p-3.5 rounded-xl border border-[#23355D] space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-200 flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addForm.auto_generate_password}
                        onChange={(e) => setAddForm({ ...addForm, auto_generate_password: e.target.checked })}
                      />
                      Auto-generate Secure Temporary Password
                    </label>
                  </div>

                  {!addForm.auto_generate_password && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Initial Password *</label>
                        <input
                          type="password"
                          required
                          value={addForm.password}
                          onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                          placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                          className="w-full p-2 bg-[#162345] border border-[#23355D] rounded-xl text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Confirm Password *</label>
                        <input
                          type="password"
                          required
                          value={addForm.confirm_password}
                          onChange={(e) => setAddForm({ ...addForm, confirm_password: e.target.value })}
                          placeholder="Re-enter password"
                          className="w-full p-2 bg-[#162345] border border-[#23355D] rounded-xl text-white"
                        />
                      </div>
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addForm.auto_generate_password ? true : addForm.must_change_password}
                      disabled={addForm.auto_generate_password}
                      onChange={(e) => setAddForm({ ...addForm, must_change_password: e.target.checked })}
                    />
                    Force password change on next login
                  </label>
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addForm.send_invite}
                      onChange={(e) => setAddForm({ ...addForm, send_invite: e.target.checked })}
                    />
                    Send invitation email (if email provider is configured)
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 bg-[#162345] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl border border-purple-400 cursor-pointer shadow flex items-center gap-1.5"
                  >
                    {submitting ? <><Loader2 size={14} className="animate-spin" /> Creating...</> : <><Plus size={14} /> Create User</>}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 2. EDIT USER MODAL */}
      {editTarget && editForm && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#111C35] max-w-lg w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED] space-y-4 my-6">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <Edit size={18} className="text-purple-400" /> Edit Account ({editTarget.user_code || `#${editTarget.id}`})
              </h3>
              <button onClick={() => setEditTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleEditUserSubmit} className="space-y-3.5 text-xs">
              {formError && (
                <div className="p-3 bg-rose-950/80 border border-rose-600 text-rose-200 rounded-xl flex items-center gap-2 font-semibold">
                  <AlertCircle size={15} className="shrink-0" /> {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.full_name}
                    onChange={(e) => { setEditForm({ ...editForm, full_name: e.target.value }); setEditConfirmPending(false); }}
                    className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">User ID *</label>
                  <input
                    type="text"
                    required
                    value={editForm.user_code}
                    onChange={(e) => { setEditForm({ ...editForm, user_code: e.target.value.toUpperCase() }); setEditConfirmPending(false); }}
                    className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-amber-300 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => { setEditForm({ ...editForm, email: e.target.value }); setEditConfirmPending(false); }}
                    className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-cyan-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={editForm.phone}
                    onChange={(e) => { setEditForm({ ...editForm, phone: e.target.value }); setEditConfirmPending(false); }}
                    className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Role *</label>
                  <select
                    value={editForm.role}
                    disabled={currentUser && Number(currentUser.id) === Number(editTarget.id)}
                    onChange={(e) => {
                      const r = e.target.value;
                      setEditConfirmPending(false);
                      setEditForm({
                        ...editForm,
                        role: r,
                        club_id: r === 'CLUB_ADMIN' ? (editForm.club_id || clubs[0]?.id || 1) : ''
                      });
                    }}
                    className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-purple-300 font-bold disabled:opacity-50"
                  >
                    <option value="CLUB_ADMIN">CLUB_ADMIN</option>
                    <option value="COORDINATOR">COORDINATOR</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Assigned Club</label>
                  <select
                    disabled={editForm.role !== 'CLUB_ADMIN'}
                    required={editForm.role === 'CLUB_ADMIN'}
                    value={editForm.role === 'CLUB_ADMIN' ? editForm.club_id : ''}
                    onChange={(e) => { setEditForm({ ...editForm, club_id: e.target.value }); setEditConfirmPending(false); }}
                    className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-semibold disabled:opacity-40"
                  >
                    {editForm.role !== 'CLUB_ADMIN' ? (
                      <option value="">No club-specific restriction</option>
                    ) : (
                      clubs.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({c.club_code})</option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {editConfirmPending && (
                <div className="p-3 bg-amber-950/60 border border-amber-600 text-amber-200 rounded-xl space-y-1">
                  <p className="font-bold">Confirm Sensitive Role / Club Assignment Change</p>
                  <p className="text-[11px] text-slate-300">
                    Changing role or club assignment revokes existing user sessions and records a permanent audit log entry. Click "Confirm & Save" to proceed.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 bg-[#162345] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-5 py-2 text-white font-bold rounded-xl border cursor-pointer shadow ${
                    editConfirmPending ? 'bg-amber-600 hover:bg-amber-500 border-amber-400' : 'bg-[#7C3AED] hover:bg-purple-700 border-purple-400'
                  }`}
                >
                  {submitting ? 'Saving...' : (editConfirmPending ? 'Confirm & Save Changes' : 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. TRANSFER CLUB ADMIN MODAL */}
      {transferTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-amber-600 space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <ArrowRightLeft size={18} className="text-amber-400" /> Transfer Club Admin
              </h3>
              <button onClick={() => setTransferTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-950/80 border border-rose-600 text-rose-200 rounded-xl font-semibold">
                  {formError}
                </div>
              )}
              <div className="bg-[#0D162B] p-3 rounded-xl border border-[#23355D] space-y-1">
                <p className="text-slate-300">Admin: <strong className="text-white">{transferTarget.full_name}</strong> ({transferTarget.user_code})</p>
                <p className="text-slate-300">Current Club: <strong className="text-amber-300">{transferTarget.club_name || `Club ${transferTarget.club_id}`}</strong></p>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Transfer To Club *</label>
                <select
                  required
                  value={transferNewClubId}
                  onChange={(e) => setTransferNewClubId(e.target.value)}
                  className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-semibold"
                >
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id} disabled={String(c.id) === String(transferTarget.club_id)}>
                      {c.name} ({c.club_code}) {String(c.id) === String(transferTarget.club_id) ? '— [Current]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-slate-400">
                All existing attendance records remain preserved under their original club. Existing login sessions for this admin will be revoked.
              </p>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  className="px-4 py-2 bg-[#162345] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl border border-amber-400 cursor-pointer shadow"
                >
                  {submitting ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. ACTIVATE / DEACTIVATE CONFIRMATION MODAL */}
      {statusTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-rose-600 space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <Power size={18} className="text-rose-400" />
                {(statusTarget.account_state || (statusTarget.is_active ? 'ACTIVE' : 'DEACTIVATED')) === 'ACTIVE'
                  ? 'Deactivate User Account'
                  : 'Reactivate User Account'}
              </h3>
              <button onClick={() => setStatusTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-950/80 border border-rose-600 text-rose-200 rounded-xl text-xs font-semibold">
                {formError}
              </div>
            )}

            <div className="text-xs text-slate-300 space-y-2 bg-[#0D162B] p-4 rounded-xl border border-[#23355D]">
              <p>Account: <strong className="text-white">{statusTarget.full_name}</strong> ({statusTarget.email})</p>
              {(statusTarget.account_state || (statusTarget.is_active ? 'ACTIVE' : 'DEACTIVATED')) === 'ACTIVE' ? (
                <p className="text-rose-300">
                  Deactivating prevents new logins and immediately revokes active tokens. All historical attendance, OD reports, correction records, and audit logs are preserved.
                </p>
              ) : (
                <p className="text-emerald-300">
                  Reactivating restores login access according to this account&apos;s assigned role ({statusTarget.role}).
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D] text-xs">
              <button
                onClick={() => setStatusTarget(null)}
                className="px-4 py-2 bg-[#162345] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleStatusConfirm}
                disabled={submitting}
                className={`px-4 py-2 text-white font-bold rounded-xl cursor-pointer shadow ${
                  (statusTarget.account_state || (statusTarget.is_active ? 'ACTIVE' : 'DEACTIVATED')) === 'ACTIVE'
                    ? 'bg-rose-700 hover:bg-rose-600 border border-rose-500'
                    : 'bg-emerald-700 hover:bg-emerald-600 border border-emerald-500'
                }`}
              >
                {submitting ? 'Updating...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. SECURE PASSWORD RESET MODAL */}
      {resetTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED] space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <KeyRound size={18} className="text-amber-400" /> Initiate Secure Password Reset
              </h3>
              <button onClick={() => setResetTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {oneTimeSecret ? (
              <div className="space-y-4 text-xs">
                <div className="p-4 bg-emerald-950/50 border border-emerald-700 rounded-xl space-y-2">
                  <p className="font-bold text-emerald-300">{oneTimeSecret.title}</p>
                  <div className="bg-[#0D162B] p-3 rounded-lg border border-[#23355D] flex items-center justify-between gap-2">
                    <code className="text-sm font-mono font-bold text-white">{oneTimeSecret.temp_password}</code>
                    <button
                      type="button"
                      onClick={() => handleCopyText(oneTimeSecret.temp_password)}
                      className="px-3 py-1 bg-[#7C3AED] text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedSecret ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                    </button>
                  </div>
                  <p className="text-[11px] text-amber-300">
                    Existing sessions revoked. User will be forced to set a new permanent password on next login.
                  </p>
                </div>
                <div className="flex justify-end">
                  <button onClick={() => setResetTarget(null)} className="px-5 py-2 bg-[#7C3AED] text-white font-bold rounded-xl cursor-pointer">
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-3.5 text-xs">
                {formError && (
                  <div className="p-3 bg-rose-950/80 border border-rose-600 text-rose-200 rounded-xl font-semibold">
                    {formError}
                  </div>
                )}

                <div className="bg-[#0D162B] p-3 rounded-xl border border-[#23355D]">
                  <p className="text-white font-bold">{resetTarget.full_name}</p>
                  <p className="text-cyan-300 font-mono">{resetTarget.email} ({resetTarget.user_code})</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Existing passwords cannot be retrieved. Resetting revokes active sessions and forces password change on next login.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setResetMode('auto')}
                    className={`flex-1 py-2 rounded-xl font-bold border cursor-pointer ${
                      resetMode === 'auto' ? 'bg-[#7C3AED] text-white border-purple-400' : 'bg-[#162345] text-slate-300 border-[#23355D]'
                    }`}
                  >
                    Auto-Generate Temp Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetMode('manual')}
                    className={`flex-1 py-2 rounded-xl font-bold border cursor-pointer ${
                      resetMode === 'manual' ? 'bg-[#7C3AED] text-white border-purple-400' : 'bg-[#162345] text-slate-300 border-[#23355D]'
                    }`}
                  >
                    Enter Temp Password
                  </button>
                </div>

                {resetMode === 'manual' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Temporary Password *</label>
                      <input
                        type="password"
                        required
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                        className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Confirm Temporary Password *</label>
                      <input
                        type="password"
                        required
                        value={resetConfirmVal}
                        onChange={(e) => setResetConfirmVal(e.target.value)}
                        placeholder="Confirm temporary password"
                        className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white"
                      />
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetSendEmail}
                    onChange={(e) => setResetSendEmail(e.target.checked)}
                  />
                  Send reset notification email (if server email provider configured)
                </label>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-4 py-2 bg-[#162345] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl border border-purple-400 cursor-pointer shadow"
                  >
                    {submitting ? 'Resetting...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 6. ACCOUNT DETAILS & ACTIVITY HISTORY MODAL */}
      {detailTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#111C35] max-w-2xl w-full rounded-2xl p-6 shadow-2xl border-2 border-cyan-600 space-y-4 my-6">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <Shield size={18} className="text-cyan-400" /> Account Details & Activity History
              </h3>
              <button onClick={() => setDetailTarget(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#0D162B] p-4 rounded-xl border border-[#23355D] text-xs">
              <div><span className="text-slate-400 block text-[10px]">FULL NAME</span><strong className="text-white">{detailTarget.full_name}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">USER ID</span><strong className="text-amber-300 font-mono">{detailTarget.user_code} (#{detailTarget.id})</strong></div>
              <div><span className="text-slate-400 block text-[10px]">EMAIL</span><strong className="text-cyan-300 font-mono break-all">{detailTarget.email}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">PHONE NUMBER</span><strong className="text-white font-mono">{detailTarget.phone || '—'}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">ROLE</span><strong className="text-purple-300">{detailTarget.role}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">ASSIGNED CLUB</span><strong className="text-white">{detailTarget.club_name || 'N/A'}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">ACCOUNT STATE</span><strong className={detailTarget.account_state === 'ACTIVE' ? 'text-emerald-400' : 'text-rose-400'}>{detailTarget.account_state}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">CREATED AT</span><strong className="text-slate-300 font-mono">{detailTarget.created_at || '—'}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">LAST LOGIN</span><strong className="text-slate-300 font-mono">{detailTarget.last_login_at || 'Never'}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">PASSWORD CHANGED</span><strong className="text-slate-300 font-mono">{detailTarget.password_changed_at || 'Initial'}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">UPDATED AT</span><strong className="text-slate-300 font-mono">{detailTarget.updated_at || '—'}</strong></div>
              <div><span className="text-slate-400 block text-[10px]">TEMP PASSWORD PENDING</span><strong className="text-amber-300">{detailTarget.must_change_password ? 'Yes' : 'No'}</strong></div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Clock size={14} className="text-purple-400" /> Audit & Activity Trail ({detailLogs.length})
              </h4>
              <div className="max-h-60 overflow-y-auto bg-[#0D162B] rounded-xl border border-[#23355D] divide-y divide-[#23355D] text-xs">
                {loadingLogs ? (
                  <div className="p-4 text-center text-slate-400">Loading account activity...</div>
                ) : detailLogs.length === 0 ? (
                  <div className="p-4 text-center text-slate-400">No recorded activity for this account yet.</div>
                ) : (
                  detailLogs.map((l) => (
                    <div key={l.id} className="p-3 space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-amber-300">{l.action}</span>
                        <span className="text-[10px] font-mono text-cyan-300">{l.timestamp}</span>
                      </div>
                      <p className="text-slate-300 text-[11px]">{l.details}</p>
                      <p className="text-[10px] text-slate-500">Actor: {l.user_name || l.user} ({l.user_role})</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#23355D]">
              <button onClick={() => setDetailTarget(null)} className="px-4 py-2 bg-[#7C3AED] text-white font-bold rounded-xl text-xs cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. BULK USER EXCEL IMPORT MODAL */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#111C35] max-w-4xl w-full rounded-2xl p-6 shadow-2xl border-2 border-cyan-600 space-y-4 my-6">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <div>
                <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                  <Upload size={18} className="text-cyan-400" /> Bulk Excel / CSV User Onboarding
                </h3>
                <p className="text-[11px] text-slate-400">
                  Preview & validate rows before creating accounts. Passwords are never imported from Excel — secure temporary passwords are generated automatically.
                </p>
              </div>
              <button onClick={() => setShowImportModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-950/80 border border-rose-600 text-rose-200 rounded-xl text-xs font-semibold">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0D162B] p-4 rounded-xl border border-[#23355D] text-xs">
              <label className="flex items-center gap-3 cursor-pointer">
                <span className="px-3.5 py-2 bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl border border-purple-400">
                  Choose .xlsx / .csv File
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xlsm,.csv"
                  onChange={handleFileSelected}
                  className="hidden"
                />
                <span className="text-slate-400">
                  {importing ? 'Processing file...' : 'Columns: User ID, Full Name, Email, Phone Number, Role, Assigned Club Code'}
                </span>
              </label>

              <button
                type="button"
                onClick={() => api.downloadUsersImportTemplate()}
                className="px-3.5 py-2 bg-[#162345] hover:bg-[#1E293B] text-cyan-300 font-bold rounded-xl border border-[#23355D] flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} /> Download Template
              </button>
            </div>

            {importPreview && !importResult && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
                  <div className="bg-[#162345] p-3 rounded-xl border border-[#23355D]">
                    <span className="text-[10px] text-slate-400 block">TOTAL ROWS</span>
                    <strong className="text-lg text-white">{importPreview.summary.total_rows}</strong>
                  </div>
                  <div className="bg-emerald-950/40 p-3 rounded-xl border border-emerald-700">
                    <span className="text-[10px] text-emerald-400 block">VALID ROWS</span>
                    <strong className="text-lg text-emerald-300">{importPreview.summary.valid_rows}</strong>
                  </div>
                  <div className="bg-rose-950/40 p-3 rounded-xl border border-rose-700">
                    <span className="text-[10px] text-rose-400 block">INVALID ROWS</span>
                    <strong className="text-lg text-rose-300">{importPreview.summary.invalid_rows}</strong>
                  </div>
                  <div className="bg-amber-950/40 p-3 rounded-xl border border-amber-700">
                    <span className="text-[10px] text-amber-400 block">DUPLICATE ROWS</span>
                    <strong className="text-lg text-amber-300">{importPreview.summary.duplicate_rows}</strong>
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto border border-[#23355D] rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#162345] text-slate-200 sticky top-0">
                      <tr>
                        <th className="p-2.5">Row</th>
                        <th className="p-2.5">User ID</th>
                        <th className="p-2.5">Full Name</th>
                        <th className="p-2.5">Email</th>
                        <th className="p-2.5">Role</th>
                        <th className="p-2.5">Club</th>
                        <th className="p-2.5">Status / Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#23355D]">
                      {importPreview.rows.map((r) => (
                        <tr key={r.row_number} className="bg-[#0D162B]">
                          <td className="p-2.5 font-mono text-slate-400">{r.row_number}</td>
                          <td className="p-2.5 font-mono text-amber-300">{r.user_code || '—'}</td>
                          <td className="p-2.5 text-white font-semibold">{r.full_name || '—'}</td>
                          <td className="p-2.5 font-mono text-cyan-300">{r.email || '—'}</td>
                          <td className="p-2.5 text-purple-300">{r.role || '—'}</td>
                          <td className="p-2.5 text-slate-300">{r.club_name}</td>
                          <td className="p-2.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.status === 'VALID' ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' :
                              r.status === 'DUPLICATE' ? 'bg-amber-950 text-amber-300 border border-amber-700' :
                              'bg-rose-950 text-rose-300 border border-rose-700'
                            }`}>
                              {r.status}
                            </span>
                            {r.errors?.length > 0 && (
                              <span className="block text-[10px] text-rose-300 mt-1">{r.errors.join('; ')}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D] text-xs">
                  <button
                    onClick={() => setShowImportModal(false)}
                    className="px-4 py-2 bg-[#162345] text-slate-300 font-bold rounded-xl border border-[#23355D] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmImport}
                    disabled={importing || importPreview.summary.valid_rows === 0}
                    className="px-5 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-bold rounded-xl cursor-pointer shadow"
                  >
                    {importing ? 'Importing...' : `Import ${importPreview.summary.valid_rows} Valid User(s)`}
                  </button>
                </div>
              </div>
            )}

            {importResult && (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 bg-emerald-950/50 border border-emerald-700 rounded-xl text-emerald-200 font-semibold">
                  Imported {importResult.created_count} user account(s). Save these one-time temporary passwords now; they cannot be retrieved later.
                </div>
                <div className="max-h-64 overflow-y-auto border border-[#23355D] rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#162345] text-slate-200 sticky top-0">
                      <tr>
                        <th className="p-2.5">User ID</th>
                        <th className="p-2.5">Full Name</th>
                        <th className="p-2.5">Email</th>
                        <th className="p-2.5">Role</th>
                        <th className="p-2.5">Temporary Password</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#23355D]">
                      {(importResult.created_accounts || []).map((acc) => (
                        <tr key={acc.id} className="bg-[#0D162B]">
                          <td className="p-2.5 font-mono text-amber-300">{acc.user_code}</td>
                          <td className="p-2.5 text-white font-bold">{acc.full_name}</td>
                          <td className="p-2.5 font-mono text-cyan-300">{acc.email}</td>
                          <td className="p-2.5 text-purple-300">{acc.role}</td>
                          <td className="p-2.5 font-mono font-bold text-emerald-300">{acc.temporary_password}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => setShowImportModal(false)}
                    className="px-5 py-2 bg-[#7C3AED] text-white font-bold rounded-xl cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
