import React, { useState, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';
import { Lock, Mail, AlertCircle, KeyRound, CheckCircle2, Loader2 } from 'lucide-react';

export const Login = () => {
  const { login, completeTemporaryPasswordChange } = useContext(AuthContext);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [forceChangeChallenge, setForceChangeChallenge] = useState(null);
  const [permPassword, setPermPassword] = useState('');
  const [permConfirm, setPermConfirm] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [canVerifyOtp, setCanVerifyOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [otpCompleted, setOtpCompleted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res && res.requires_password_change && res.change_token) {
        setForceChangeChallenge({
          changeToken: res.change_token,
          user: res.user,
          message: res.message
        });
        setPermPassword('');
        setPermConfirm('');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Invalid credentials. Please check registered email and password.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteForcePasswordChange = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (permPassword !== permConfirm) {
      setErrorMsg('New password and confirmation password do not match.');
      return;
    }
    setLoading(true);
    try {
      await completeTemporaryPasswordChange(forceChangeChallenge.changeToken, permPassword, permConfirm);
      setForceChangeChallenge(null);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update permanent password.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotLoading(true);
    try {
      const res = await api.forgotPassword(forgotEmail.trim());
      setForgotMsg(res.message || 'Password reset request logged and sent to Super Admin.');
      setCanVerifyOtp(Boolean(res.can_verify_otp));
      setOtpCompleted(false);
      setForgotSubmitted(true);
    } catch (err) {
      setForgotError(err.message || 'Unable to process password reset request. Please check the email and try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleOtpResetSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotLoading(true);
    try {
      const res = await api.resetPasswordWithOTP(forgotEmail.trim(), otpCode.trim(), newResetPassword.trim());
      setForgotMsg(res.message || 'Password updated successfully.');
      setCanVerifyOtp(false);
      setOtpCompleted(true);
    } catch (err) {
      setForgotError(err.message || 'Failed to verify OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8 bg-[#090D16]">
      <div className="max-w-md w-full space-y-6">
        
        {/* Institutional Branding Card Header */}
        <div className="text-center bg-[#111C35] p-6 rounded-t-2xl shadow-2xl border-t-4 border-[#7C3AED] border-x border-[#23355D]">
          <div className="flex justify-center mb-3">
            <img 
              src="/bhc_official_logo.png" 
              alt="BHC Crest Logo" 
              className="h-16 w-auto object-contain drop-shadow-xl"
            />
          </div>
          <h2 className="text-xl md:text-2xl font-serif font-bold text-white tracking-wide">
            BISHOP HEBER COLLEGE
          </h2>
          <p className="text-xs font-semibold text-[#D4AF37] tracking-[0.2em] uppercase mt-0.5">
            (Autonomous) &bull; Tiruchirappalli
          </p>
          <p className="text-[11px] font-medium text-slate-400 mt-2">
            College Club Attendance Management System
          </p>
        </div>

        {/* Login Form Body (Pure Email/User ID + Password Login or Mandatory Temp Password Reset) */}
        <div className="bg-[#162345] py-8 px-6 shadow-2xl rounded-b-2xl border-x border-b border-[#23355D]">
          {errorMsg && (
            <div className="mb-4 p-3.5 bg-rose-950/70 border border-rose-700 text-rose-200 rounded-xl text-xs font-semibold flex items-center gap-2 shadow">
              <AlertCircle size={16} className="text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {forceChangeChallenge ? (
            <form className="space-y-4" onSubmit={handleCompleteForcePasswordChange}>
              <div className="p-3 bg-amber-950/50 border border-amber-700/70 rounded-xl text-xs text-amber-200 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <KeyRound size={14} className="text-amber-300" /> Temporary Password Change Required
                </p>
                <p className="text-[11px] text-slate-300">
                  Signed in as <strong>{forceChangeChallenge.user?.full_name}</strong> ({forceChangeChallenge.user?.email}). Set a strong permanent password to continue.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 uppercase tracking-wider">
                  New Permanent Password
                </label>
                <input
                  type="password"
                  required
                  value={permPassword}
                  onChange={(e) => setPermPassword(e.target.value)}
                  placeholder="Min 8 chars (A-Z, a-z, 0-9, symbol)"
                  className="w-full px-3 py-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 uppercase tracking-wider">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={permConfirm}
                  onChange={(e) => setPermConfirm(e.target.value)}
                  placeholder="Re-enter permanent password"
                  className="w-full px-3 py-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { setForceChangeChallenge(null); setErrorMsg(''); setPassword(''); }}
                  className="px-4 py-2.5 bg-[#0D162B] hover:bg-[#1E293B] text-slate-300 text-xs font-bold rounded-xl border border-[#23355D] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg border border-purple-400 flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                >
                  {loading ? <><Loader2 size={15} className="animate-spin" /> Updating...</> : 'Update Password & Continue'}
                </button>
              </div>
            </form>
          ) : (
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1 uppercase tracking-wider">
                Email / User ID
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail size={16} />
                </div>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. user@bhc.edu.in"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-transparent font-medium"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotSubmitted(false);
                    setForgotError('');
                    setCanVerifyOtp(false);
                    setOtpCompleted(false);
                    setOtpCode('');
                    setNewResetPassword('');
                    setShowForgotModal(true);
                  }}
                  className="text-[11px] font-semibold text-[#8B5CF6] hover:text-purple-300 transition-colors cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock size={16} />
                </div>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-transparent font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-lg transition-colors border border-purple-400 flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Authenticating...
                </>
              ) : (
                'Sign In to BHC ERP'
              )}
            </button>
          </form>
          )}
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border border-[#23355D] space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <h3 className="font-serif font-bold text-base text-white flex items-center gap-2">
                <KeyRound size={18} className="text-[#8B5CF6]" /> Password Reset Request
              </h3>
              <button 
                onClick={() => setShowForgotModal(false)} 
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            
            {!forgotSubmitted ? (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                {forgotError && (
                  <div className="p-3 bg-rose-950/70 border border-rose-700 text-rose-200 rounded-xl text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={15} className="text-rose-400 shrink-0" />
                    <span>{forgotError}</span>
                  </div>
                )}
                <p className="text-xs text-slate-300">
                  Enter your registered email address or User ID. A password reset ticket will be sent to the Super Admin.
                </p>
                <input
                  type="text"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="e.g. club01.admin@bhc.edu.in"
                  className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white text-sm"
                />
                <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                  <button 
                    type="button" 
                    onClick={() => setShowForgotModal(false)} 
                    className="px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-[#162345] rounded-xl border border-[#23355D] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={forgotLoading}
                    className="px-4 py-2 text-xs bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl shadow border border-purple-400 flex items-center gap-1.5 cursor-pointer"
                  >
                    {forgotLoading ? 'Submitting...' : 'Submit Request'}
                  </button>
                </div>
              </form>
            ) : canVerifyOtp ? (
              <form onSubmit={handleOtpResetSubmit} className="space-y-4">
                {forgotError && (
                  <div className="p-3 bg-rose-950/70 border border-rose-700 text-rose-200 rounded-xl text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={15} className="text-rose-400 shrink-0" />
                    <span>{forgotError}</span>
                  </div>
                )}
                <p className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800 p-3 rounded-xl">
                  {forgotMsg}
                </p>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">6-Digit OTP from Email</label>
                  <input
                    type="text"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white text-sm font-mono tracking-widest"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">New Password (min 6 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newResetPassword}
                    onChange={(e) => setNewResetPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-[#23355D]">
                  <button
                    type="button"
                    onClick={() => { setShowForgotModal(false); setForgotSubmitted(false); setCanVerifyOtp(false); }}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-[#162345] rounded-xl border border-[#23355D] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="px-4 py-2 text-xs bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl shadow border border-purple-400 cursor-pointer"
                  >
                    {forgotLoading ? 'Updating...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="text-center py-4 space-y-3">
                <CheckCircle2 size={40} className="text-emerald-400 mx-auto" />
                <h4 className="font-bold text-sm text-white">
                  {otpCompleted ? 'Password Reset Successful' : 'Reset Request Recorded'}
                </h4>
                <p className="text-xs text-slate-300">
                  {forgotMsg || 'Instructions have been logged. Please contact your Super Admin for password reset verification.'}
                </p>
                <button
                  onClick={() => {
                    setShowForgotModal(false);
                    setForgotSubmitted(false);
                    setCanVerifyOtp(false);
                    setOtpCompleted(false);
                    setForgotEmail('');
                  }}
                  className="px-4 py-2 text-xs bg-[#162345] hover:bg-[#1E293B] text-white font-bold rounded-xl border border-[#23355D] cursor-pointer"
                >
                  Return to Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

