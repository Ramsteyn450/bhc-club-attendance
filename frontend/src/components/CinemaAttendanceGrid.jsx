import React, { useState, useRef, useEffect } from 'react';
import { CheckCircle, XCircle, CheckSquare, RotateCcw, Save, Search, Filter, Calendar, MapPin, Clock, Plus, Edit, AlertCircle, Image, Upload, X, ShieldAlert, Send } from 'lucide-react';
import { api } from '../services/api';

export const CinemaAttendanceGrid = ({
  events = [],
  members = [],
  selectedEvent,
  onSelectEvent,
  attendanceRecords = [],
  onStatusChange,
  onSelectAllPresent,
  onClearAll,
  onSaveDraft,
  onSubmitSession,
  sessionState = 'DRAFT',
  onCreateProgram,
  onEditProgram,
  loading = false,
  windowInfo = null,
  effectiveStatus = 'DRAFT',
  canMarkAttendance = true,
  pendingCorrections = [],
  onRefreshAttendance
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');

  // Modals inside Attendance Page
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);

  // Correction Form State
  const [correctionStudentId, setCorrectionStudentId] = useState('');
  const [correctionRequestedStatus, setCorrectionRequestedStatus] = useState('PRESENT');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionSubmitting, setCorrectionSubmitting] = useState(false);
  const [correctionFeedback, setCorrectionFeedback] = useState(null);

  // Banner photo upload state
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState(null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const bannerInputRef = useRef(null);

  // Live 2-Hour Window Countdown Timer (Decided by Server Window Info)
  const [countdownSeconds, setCountdownSeconds] = useState(windowInfo?.seconds_remaining || 0);

  useEffect(() => {
    if (windowInfo?.seconds_remaining !== undefined) {
      setCountdownSeconds(windowInfo.seconds_remaining);
    }
  }, [windowInfo]);

  useEffect(() => {
    if (effectiveStatus === 'OPEN' && countdownSeconds > 0) {
      const timer = setInterval(() => {
        setCountdownSeconds(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            if (onRefreshAttendance) onRefreshAttendance();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [effectiveStatus, countdownSeconds]);

  const formatCountdown = (secs) => {
    if (secs <= 0) return '00:00:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${h < 10 ? '0' + h : h}:${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;
  };

  // Program Forms
  const [newProg, setNewProg] = useState({
    title: '',
    description: '',
    event_date: new Date().toISOString().split('T')[0],
    start_time: '10:00 AM',
    end_time: '01:00 PM',
    venue: 'BHC Auditorium',
    number_of_days: 1
  });

  const [editProg, setEditProg] = useState({
    title: '',
    description: '',
    event_date: '',
    start_time: '10:00 AM',
    end_time: '01:00 PM',
    venue: '',
    number_of_days: 1,
    status: 'UPCOMING'
  });

  const activeMembersList = members.filter(m => m.status === 'ACTIVE');
  const totalCount = activeMembersList.length > 0 ? activeMembersList.length : members.length;
  const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
  const absentCount = attendanceRecords.filter(r => r.status === 'ABSENT').length;
  const unmarkedCount = totalCount - presentCount - absentCount;
  const attendancePct = totalCount > 0 ? ((presentCount / totalCount) * 100).toFixed(1) : '0.0';

  const departments = Array.from(new Set(members.map(m => m.department)));

  const filteredMembers = members.filter(m => {
    const matchSearch = m.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        m.roll_number.toLowerCase().includes(searchTerm.toLowerCase());
    const matchDept = !deptFilter || m.department === deptFilter;
    const matchShift = !shiftFilter || m.shift === shiftFilter;
    return matchSearch && matchDept && matchShift;
  });

  // CRITICAL RULE: Session submission state
  const isSessionSubmitted = sessionState === 'SUBMITTED' || effectiveStatus === 'SUBMITTED';

  // Only students with submitted attendance (PRESENT or ABSENT)
  const submittedMembers = members.filter(m => {
    const rec = attendanceRecords.find(r => r.student_id === m.id);
    return rec && (rec.status === 'PRESENT' || rec.status === 'ABSENT');
  });

  const handleBannerChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
  };

  const handleClearBanner = () => {
    setBannerFile(null);
    setBannerPreview(null);
    if (bannerInputRef.current) bannerInputRef.current.value = '';
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newProg.title || !newProg.event_date || !newProg.venue) return;

    let banner_url = '';

    if (bannerFile) {
      setBannerUploading(true);
      try {
        const data = await api.uploadBanner(bannerFile);
        if (data && data.banner_url) {
          banner_url = data.banner_url;
        }
      } catch (err) {
        console.error('Banner upload failed:', err);
      } finally {
        setBannerUploading(false);
      }
    }

    if (onCreateProgram) await onCreateProgram({ ...newProg, banner_url });
    setShowCreateModal(false);
    setNewProg({
      title: '',
      description: '',
      event_date: new Date().toISOString().split('T')[0],
      start_time: '10:00 AM',
      end_time: '01:00 PM',
      venue: 'BHC Auditorium',
      number_of_days: 1
    });
    handleClearBanner();
  };

  const handleOpenEdit = () => {
    if (!selectedEvent) return;
    if (selectedEvent.can_edit_program === false) {
      alert("Program editing is locked 2 hours before the start time.");
      return;
    }
    const times = (selectedEvent.event_time || '10:00 AM - 01:00 PM').split(' - ');
    setEditProg({
      title: selectedEvent.title || '',
      description: selectedEvent.description || '',
      event_date: selectedEvent.event_date || '',
      start_time: times[0] || '10:00 AM',
      end_time: times[1] || '01:00 PM',
      venue: selectedEvent.venue || '',
      number_of_days: selectedEvent.number_of_days || 1,
      banner_url: selectedEvent.banner_url || '',
      status: selectedEvent.status || 'UPCOMING'
    });
    setBannerFile(null);
    setBannerPreview(selectedEvent.banner_url || null);
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEvent || !onEditProgram) return;

    let banner_url = editProg.banner_url;

    if (bannerFile) {
      setBannerUploading(true);
      try {
        const data = await api.uploadBanner(bannerFile);
        if (data && data.banner_url) {
          banner_url = data.banner_url;
        }
      } catch (err) {
        console.error('Banner upload failed:', err);
      } finally {
        setBannerUploading(false);
      }
    }

    await onEditProgram(selectedEvent.id, { ...editProg, banner_url });
    setShowEditModal(false);
    handleClearBanner();
  };

  const handleOpenCorrection = (studentId = null) => {
    if (!isSessionSubmitted) return;

    if (submittedMembers.length === 0) {
      alert("No submitted student attendance records found for correction. Only submitted PRESENT or ABSENT records can be corrected.");
      return;
    }

    const targetStudent = studentId && submittedMembers.some(m => m.id === studentId)
      ? submittedMembers.find(m => m.id === studentId)
      : submittedMembers[0];

    const initialId = targetStudent ? targetStudent.id : '';
    setCorrectionStudentId(initialId);
    const rec = attendanceRecords.find(r => r.student_id === initialId);
    setCorrectionRequestedStatus(rec?.status === 'PRESENT' ? 'ABSENT' : 'PRESENT');
    setCorrectionReason('');
    setCorrectionFeedback(null);
    setShowCorrectionModal(true);
  };

  const handleCorrectionSubmit = async (e) => {
    e.preventDefault();
    if (!correctionStudentId || !correctionReason.trim()) return;

    setCorrectionSubmitting(true);
    setCorrectionFeedback(null);
    try {
      const res = await api.submitCorrectionRequest({
        event_id: selectedEvent.id,
        student_id: parseInt(correctionStudentId),
        requested_status: correctionRequestedStatus,
        reason: correctionReason.trim()
      });

      if (res.code === 'CORRECTION_NOT_ALLOWED' || res.code === 'CORRECTION_ALREADY_PENDING' || res.error || (res.message && res.message.includes('already pending'))) {
        setCorrectionFeedback({ type: 'error', text: res.message || 'A correction request is already pending or not allowed.' });
      } else {
        setCorrectionFeedback({ type: 'success', text: res.message || 'Correction request submitted to Coordinator successfully!' });
        if (onRefreshAttendance) onRefreshAttendance();
        setTimeout(() => {
          setShowCorrectionModal(false);
          setCorrectionFeedback(null);
        }, 1800);
      }
    } catch (err) {
      setCorrectionFeedback({ type: 'error', text: 'Failed to submit correction request. Please try again.' });
    } finally {
      setCorrectionSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Header Banner with Program Creation & Selection Controls */}
      <div className="bg-[#111C35] p-5 rounded-2xl border border-[#23355D] shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-amber-300 bg-[#7C3AED] px-2.5 py-0.5 rounded uppercase border border-purple-400">
                MANUAL ATTENDANCE ENGINE
              </span>
              <span className="text-[10px] text-[#06B6D4] font-mono font-bold">CINEMA TICKET BOOKING GRID UI</span>
            </div>
            <h2 className="text-xl font-serif font-bold text-white mt-1">Select Program & Mark Student Attendance</h2>
          </div>

          {/* REQUIREMENT: + Create Program Button & Program Selector */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <button
              onClick={() => setShowCreateModal(true)}
              className="bg-[#7C3AED] hover:bg-purple-700 text-white font-extrabold text-xs px-3.5 py-2.5 rounded-xl shadow border border-purple-400 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={15} /> + Create Program
            </button>

            <div className="w-full md:w-72">
              <select
                value={selectedEvent?.id || ''}
                onChange={(e) => {
                  const ev = events.find(item => item.id === parseInt(e.target.value));
                  if (ev && onSelectEvent) onSelectEvent(ev);
                }}
                className="w-full p-2.5 bg-[#162345] border border-[#23355D] rounded-xl text-white font-bold text-xs focus:ring-2 focus:ring-[#7C3AED]"
              >
                {events.map(ev => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.event_date})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Selected Program Metadata & Edit Action */}
        {selectedEvent && (
          <div className="bg-[#162345] p-3.5 rounded-xl border border-[#23355D] flex flex-wrap justify-between items-center gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-slate-300 font-medium">
              {/* Banner thumbnail if available */}
              {selectedEvent.banner_url && (
                <img
                  src={selectedEvent.banner_url}
                  alt="Program Banner"
                  className="h-12 w-20 object-cover rounded-lg border border-purple-500 shadow-md flex-shrink-0"
                />
              )}
              <span className="flex items-center gap-1.5 text-white font-bold"><Calendar size={14} className="text-[#06B6D4]" /> {selectedEvent.event_date} ({selectedEvent.day_of_week || 'Monday'})</span>
              <span className="flex items-center gap-1.5"><Clock size={14} className="text-purple-300" /> {selectedEvent.event_time}</span>
              <span className="flex items-center gap-1.5"><MapPin size={14} className="text-amber-400" /> {selectedEvent.venue}</span>

              {/* Program Edit Deadline Information Label */}
              {selectedEvent.edit_deadline_display && (
                <span className="text-[11px] font-mono text-purple-300 bg-[#0D162B] px-2.5 py-1 rounded-lg border border-purple-500/40">
                  Edit deadline: <strong className="text-white">{selectedEvent.edit_deadline_display}</strong>
                </span>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              {/* Program Edit Button with UX Tooltip & Lock */}
              <button
                onClick={handleOpenEdit}
                disabled={selectedEvent.can_edit_program === false}
                title={selectedEvent.can_edit_program === false ? "Program editing is locked 2 hours before the start time." : "Edit Program"}
                className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                  selectedEvent.can_edit_program !== false
                    ? 'bg-[#0D162B] hover:bg-[#1E293B] text-cyan-300 border border-cyan-800 cursor-pointer shadow'
                    : 'bg-[#1E293B]/50 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                }`}
              >
                <Edit size={13} /> Edit Program
              </button>

              {/* Meaningful Dynamic Lifecycle Status Tag */}
              <span className={`px-3 py-1 rounded-full font-bold text-[10px] uppercase border ${
                selectedEvent.lifecycle_status === 'CANCELLED' ? 'bg-rose-950 text-rose-300 border-rose-700' :
                selectedEvent.lifecycle_status === 'COMPLETED' ? 'bg-blue-950 text-blue-300 border-blue-700' :
                selectedEvent.lifecycle_status === 'ATTENDANCE OPEN' ? 'bg-emerald-950 text-emerald-300 border-emerald-700' :
                selectedEvent.lifecycle_status === 'ATTENDANCE CLOSED' ? 'bg-slate-800 text-slate-300 border-slate-700' :
                'bg-purple-950 text-purple-300 border-purple-700'
              }`}>
                {selectedEvent.lifecycle_status || (selectedEvent.status || 'ASSIGNED')}
              </span>
            </div>
          </div>
        )}

        {/* REQUIREMENT: ATTENDANCE TIME WINDOW STATUS & LIVE COUNTDOWN BAR */}
        {selectedEvent && (
          <div>
            {/* CASE B: OPEN */}
            {effectiveStatus === 'OPEN' && !isSessionSubmitted && (
              <div className="bg-emerald-950/70 border-2 border-emerald-500 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-xl animate-fadeIn">
                <div className="flex items-center gap-3">
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0 shadow-lg shadow-emerald-400/50"></span>
                  <div>
                    <h4 className="text-sm font-bold text-emerald-300 font-serif flex items-center gap-2">
                      🟢 ATTENDANCE OPEN &bull; ACTIVE 2-HOUR WINDOW
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Started at <strong className="text-white">{windowInfo?.start_time_display || '10:00 AM'}</strong> &bull; Closes at <strong className="text-amber-300">{windowInfo?.deadline_time_display || '12:00 PM'} (Asia/Kolkata IST)</strong>
                    </p>
                  </div>
                </div>
                <div className="bg-[#0D162B] px-4 py-2 rounded-xl border border-emerald-600 font-mono text-center shadow">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block tracking-wider">Attendance Closes In</span>
                  <span className="text-lg font-extrabold text-amber-300 tracking-wider">{formatCountdown(countdownSeconds)}</span>
                </div>
              </div>
            )}

            {/* CASE C: NOT STARTED */}
            {effectiveStatus === 'NOT_STARTED' && (
              <div className="bg-amber-950/60 border-2 border-amber-500/80 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-xl">
                <div className="flex items-center gap-3">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-400 flex-shrink-0"></span>
                  <div>
                    <h4 className="text-sm font-bold text-amber-300 font-serif">
                      🟡 ATTENDANCE NOT STARTED
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Attendance marking opens at <strong className="text-white">{windowInfo?.start_time_display || '10:00 AM'} (Asia/Kolkata IST)</strong> on program start. Attendance is currently disabled.
                    </p>
                  </div>
                </div>
                <div className="bg-[#0D162B] px-3.5 py-1.5 rounded-xl border border-amber-700/60 font-mono text-center">
                  <span className="text-[10px] uppercase font-bold text-amber-400 block">Opens At</span>
                  <span className="text-xs font-extrabold text-white">{windowInfo?.start_time_display || '10:00 AM'}</span>
                </div>
              </div>
            )}

            {/* CASE A: MISSED / LOCKED (WITHOUT SUBMISSION) — NO REQUEST CORRECTION BUTTON */}
            {(effectiveStatus === 'MISSED' || effectiveStatus === 'LOCKED') && !isSessionSubmitted && (
              <div className="bg-rose-950/60 border-2 border-rose-500/80 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-xl">
                <div className="flex items-center gap-3">
                  <span className="w-3.5 h-3.5 rounded-full bg-rose-500 flex-shrink-0"></span>
                  <div>
                    <h4 className="text-sm font-bold text-rose-300 font-serif">
                      🔴 ATTENDANCE LOCKED &bull; 2-HOUR WINDOW CLOSED
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Attendance was not submitted within the allowed time.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* CASE D: SUBMITTED SESSION — CORRECTION AVAILABLE */}
            {isSessionSubmitted && (
              <div className="bg-blue-950/60 border-2 border-blue-500/80 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-xl">
                <div className="flex items-center gap-3">
                  <CheckCircle size={22} className="text-blue-400 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold text-blue-300 font-serif">
                      🔵 ATTENDANCE SUBMITTED &bull; PERMANENTLY LOCKED
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Attendance has been submitted and is locked.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleOpenCorrection()}
                  className="bg-[#7C3AED] hover:bg-purple-700 text-white border border-purple-400 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow whitespace-nowrap"
                >
                  <AlertCircle size={14} /> Request Correction
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. LIVE SUMMARY METRIC BAR (Ticket Booking Summary) */}
      <div className="bg-[#111C35] p-4 rounded-2xl border-2 border-[#7C3AED] shadow-2xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="bg-[#162345] p-3 rounded-xl border border-[#23355D]">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">TOTAL STUDENTS</span>
          <span className="text-2xl font-extrabold text-white mt-0.5 block">{totalCount}</span>
        </div>
        <div className="bg-emerald-950/40 p-3 rounded-xl border border-emerald-800">
          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest block">PRESENT (GREEN)</span>
          <span className="text-2xl font-extrabold text-emerald-400 mt-0.5 block">{presentCount}</span>
        </div>
        <div className="bg-rose-950/40 p-3 rounded-xl border border-rose-800">
          <span className="text-[10px] font-bold text-rose-400 uppercase tracking-widest block">ABSENT (RED)</span>
          <span className="text-2xl font-extrabold text-rose-400 mt-0.5 block">{absentCount}</span>
        </div>
        <div className="bg-[#0D162B] p-3 rounded-xl border border-[#23355D]">
          <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest block">ATTENDANCE RATE</span>
          <span className="text-2xl font-extrabold text-amber-300 mt-0.5 block">{attendancePct}%</span>
        </div>
      </div>

      {/* 3. Filter Bar & Quick Controls */}
      <div className="bg-[#111C35] p-4 rounded-2xl border border-[#23355D] shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="flex flex-wrap items-center gap-2 max-w-2xl w-full">
          <div className="relative flex-1 min-w-[180px]">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search student by name or roll no..."
              className="w-full bg-[#162345] text-slate-200 placeholder-slate-400 pl-8 pr-3 py-1.5 rounded-xl border border-[#23355D] text-xs"
            />
            <Search size={14} className="absolute left-2.5 top-2 text-slate-400" />
          </div>

          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="bg-[#162345] text-slate-200 border border-[#23355D] px-2.5 py-1.5 rounded-xl text-xs font-semibold">
            <option value="">All Departments</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>

          <select value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value)} className="bg-[#162345] text-slate-200 border border-[#23355D] px-2.5 py-1.5 rounded-xl text-xs font-semibold">
            <option value="">All Shifts</option>
            <option value="Shift I">Shift I</option>
            <option value="Shift II">Shift II</option>
          </select>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={onSelectAllPresent}
            disabled={!canMarkAttendance || effectiveStatus !== 'OPEN'}
            className="bg-[#10B981] hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow flex items-center gap-1 cursor-pointer"
          >
            <CheckSquare size={14} /> Select All Present
          </button>

          <button
            onClick={onClearAll}
            disabled={!canMarkAttendance || effectiveStatus !== 'OPEN'}
            className="bg-[#162345] hover:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed text-slate-300 text-xs font-bold px-3 py-1.5 rounded-xl border border-[#23355D] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw size={14} /> Clear All
          </button>
        </div>
      </div>

      {/* 4. CINEMA TICKET SEAT-STYLE STUDENT TILES GRID */}
      <div className="bg-[#111C35] p-6 rounded-2xl border border-[#23355D] shadow-xl space-y-4">
        <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
          <h3 className="font-serif font-bold text-white text-base">
            Student Attendance Tiles ({filteredMembers.length} Students)
          </h3>

          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="flex items-center gap-1.5 text-slate-400"><span className="w-3 h-3 rounded bg-[#0D162B] border border-[#23355D]"></span> Unmarked</span>
            <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-3 h-3 rounded bg-emerald-600"></span> Present</span>
            <span className="flex items-center gap-1.5 text-rose-400"><span className="w-3 h-3 rounded bg-rose-600"></span> Absent</span>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 bg-[#0D162B] rounded-2xl border border-[#23355D] flex flex-col items-center justify-center gap-3">
            <div className="animate-spin w-8 h-8 border-3 border-[#7C3AED] border-t-transparent rounded-full"></div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Loading Program Attendance Records...</p>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-8 text-center text-slate-400 bg-[#0D162B] rounded-2xl border border-[#23355D]">
            <p className="text-xs font-bold">No students found matching your search/filters.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {filteredMembers.map((m, idx) => {
              const record = attendanceRecords.find(r => r.student_id === m.id);
              const status = record?.status || 'UNMARKED';
              const seatId = `A${idx + 1 < 10 ? '0' + (idx + 1) : idx + 1}`;
              const isPending = pendingCorrections.some(p => p.student_id === m.id || p.roll_number === m.roll_number);

              return (
                <div
                  key={m.id || idx}
                  className={`p-3.5 rounded-2xl border-2 transition-all shadow-lg flex flex-col justify-between space-y-2 relative overflow-hidden ${
                    canMarkAttendance && effectiveStatus === 'OPEN' ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    status === 'PRESENT'
                      ? 'bg-emerald-950/80 border-emerald-500 shadow-emerald-950/50'
                      : status === 'ABSENT'
                      ? 'bg-rose-950/80 border-rose-500 shadow-rose-950/50'
                      : 'bg-[#0D162B] border-[#23355D] hover:border-purple-500'
                  }`}
                  onClick={() => {
                    if (!canMarkAttendance || effectiveStatus !== 'OPEN') return;
                    const nextStatus = status === 'UNMARKED' ? 'PRESENT' : (status === 'PRESENT' ? 'ABSENT' : 'PRESENT');
                    onStatusChange(m.id, nextStatus);
                  }}
                >
                  {/* Seat ID Tag */}
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-mono font-bold text-amber-300 bg-[#162345] px-2 py-0.5 rounded border border-[#23355D]">
                      Seat {seatId}
                    </span>
                    <div className="flex items-center gap-1">
                      {isPending && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700">
                          PENDING
                        </span>
                      )}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                        status === 'PRESENT' ? 'bg-emerald-600 text-white' :
                        status === 'ABSENT' ? 'bg-rose-600 text-white' :
                        'bg-slate-700 text-slate-300'
                      }`}>
                        {status}
                      </span>
                    </div>
                  </div>

                  {/* Roll & Name */}
                  <div>
                    <p className="text-[11px] font-mono font-bold text-slate-300">{m.roll_number}</p>
                    <h4 className="font-bold text-white text-xs truncate mt-0.5">{m.student_name}</h4>
                    <p className="text-[10px] text-slate-400 truncate">{m.department} ({m.shift})</p>
                  </div>

                  {/* Quick Toggle Controls inside tile (Only when Attendance Window is OPEN) */}
                  {canMarkAttendance && effectiveStatus === 'OPEN' ? (
                    <div className="flex gap-1 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(m.id, status === 'PRESENT' ? 'UNMARKED' : 'PRESENT');
                        }}
                        className={`flex-1 py-1 rounded text-[10px] font-bold cursor-pointer transition-all ${
                          status === 'PRESENT' ? 'bg-emerald-500 text-white font-extrabold shadow' : 'bg-[#162345] text-slate-300 hover:bg-emerald-900'
                        }`}
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(m.id, status === 'ABSENT' ? 'UNMARKED' : 'ABSENT');
                        }}
                        className={`flex-1 py-1 rounded text-[10px] font-bold cursor-pointer transition-all ${
                          status === 'ABSENT' ? 'bg-rose-500 text-white font-extrabold shadow' : 'bg-[#162345] text-slate-300 hover:bg-rose-900'
                        }`}
                      >
                        Absent
                      </button>
                    </div>
                  ) : (
                    /* ONLY SHOW CORRECT BUTTON IF THE SESSION WAS ACTUALLY SUBMITTED AND STUDENT HAS STATUS */
                    isSessionSubmitted && (status === 'PRESENT' || status === 'ABSENT') && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCorrection(m.id);
                        }}
                        className="w-full mt-1 py-1 bg-[#162345] hover:bg-[#1E293B] text-cyan-300 border border-cyan-800 rounded text-[9px] font-bold cursor-pointer transition-all flex items-center justify-center gap-1"
                      >
                        <AlertCircle size={10} /> Correct
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Bottom Action Bar */}
      {canMarkAttendance && effectiveStatus === 'OPEN' ? (
        <div className="bg-[#111C35] p-4 rounded-2xl border border-[#23355D] shadow-xl flex justify-between items-center animate-fadeIn">
          <button
            onClick={onSaveDraft}
            className="bg-[#162345] hover:bg-[#1E293B] text-slate-200 font-bold text-xs px-4 py-2 rounded-xl border border-[#23355D] flex items-center gap-1.5 cursor-pointer"
          >
            <Save size={14} /> Save Draft Session
          </button>

          <button
            onClick={onSubmitSession}
            className="bg-[#7C3AED] hover:bg-purple-700 text-white font-extrabold text-xs px-6 py-2.5 rounded-xl shadow-lg border border-purple-400 flex items-center gap-2 cursor-pointer uppercase tracking-wider"
          >
            <CheckCircle size={16} /> Confirm Attendance & Submit Session
          </button>
        </div>
      ) : (
        <div className="bg-[#111C35] p-4 rounded-2xl border border-[#23355D] shadow-xl flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="text-xs text-slate-400">
            {effectiveStatus === 'NOT_STARTED' && (
              <span>⚠️ Attendance session has not started yet. Starts at <strong>{windowInfo?.start_time_display || '10:00 AM'}</strong>.</span>
            )}
            {(effectiveStatus === 'MISSED' || effectiveStatus === 'LOCKED') && !isSessionSubmitted && (
              <span>🔒 Attendance window has closed. Attendance was not submitted within the allowed time.</span>
            )}
            {isSessionSubmitted && (
              <span className="text-blue-300 font-semibold">🔒 Attendance has been submitted and is locked.</span>
            )}
          </div>

          {/* REQUEST CORRECTION BUTTON SHOWN ONLY AFTER ATTENDANCE IS SUBMITTED */}
          {isSessionSubmitted && (
            <button
              onClick={() => handleOpenCorrection()}
              className="bg-[#7C3AED] hover:bg-purple-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow border border-purple-400 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <AlertCircle size={14} /> Request Correction
            </button>
          )}
        </div>
      )}

      {/* CREATE PROGRAM MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-lg w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED]">
            <h3 className="font-serif font-bold text-lg text-white mb-4 border-b border-[#23355D] pb-2">Create New Program for Your Club</h3>
            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Program Name *</label>
                <input type="text" required value={newProg.title} onChange={(e) => setNewProg({ ...newProg, title: e.target.value })} placeholder="e.g. Annual Extension Service Camp" className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold" />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Description</label>
                <textarea rows={2} value={newProg.description} onChange={(e) => setNewProg({ ...newProg, description: e.target.value })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Date *</label>
                  <input type="date" required value={newProg.event_date} onChange={(e) => setNewProg({ ...newProg, event_date: e.target.value })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Number of Days *</label>
                  <input type="number" min={1} required value={newProg.number_of_days} onChange={(e) => setNewProg({ ...newProg, number_of_days: parseInt(e.target.value) || 1 })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Start Time</label>
                  <input type="text" value={newProg.start_time} onChange={(e) => setNewProg({ ...newProg, start_time: e.target.value })} placeholder="10:00 AM" className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">End Time</label>
                  <input type="text" value={newProg.end_time} onChange={(e) => setNewProg({ ...newProg, end_time: e.target.value })} placeholder="01:00 PM" className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Venue *</label>
                <input type="text" required value={newProg.venue} onChange={(e) => setNewProg({ ...newProg, venue: e.target.value })} placeholder="BHC Auditorium" className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
              </div>

              {/* PROGRAM BANNER PHOTO UPLOAD */}
              <div>
                <label className="block font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Image size={14} className="text-purple-400" /> Program Banner / Photo <span className="text-slate-500 font-normal">(Optional)</span>
                </label>

                {!bannerPreview ? (
                  <div
                    onClick={() => bannerInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-[#7C3AED] rounded-xl p-5 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-[#162345] transition-all group"
                  >
                    <Upload size={28} className="text-purple-400 group-hover:text-purple-300" />
                    <p className="text-slate-400 text-[11px] font-semibold">Click to upload program banner photo</p>
                    <p className="text-slate-500 text-[10px]">PNG, JPG, JPEG, GIF, WEBP — Max 10 MB</p>
                    <input
                      ref={bannerInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/gif,image/webp"
                      onChange={handleBannerChange}
                      className="hidden"
                    />
                  </div>
                ) : (
                  <div className="relative rounded-xl overflow-hidden border-2 border-purple-500 shadow-lg">
                    <img
                      src={bannerPreview}
                      alt="Program Banner Preview"
                      className="w-full h-40 object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end justify-between p-3">
                      <span className="text-white text-[11px] font-bold truncate max-w-[200px]">{bannerFile?.name}</span>
                      <button
                        type="button"
                        onClick={handleClearBanner}
                        className="bg-rose-600 hover:bg-rose-700 text-white rounded-full p-1 shadow cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => { setShowCreateModal(false); handleClearBanner(); }} className="px-3 py-1.5 text-slate-400">Cancel</button>
                <button
                  type="submit"
                  disabled={bannerUploading}
                  className="px-4 py-2 bg-[#7C3AED] text-white font-bold rounded-xl shadow border border-purple-400 flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {bannerUploading ? (
                    <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Uploading...</>
                  ) : (
                    <>Create Program</>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PROGRAM MODAL */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-lg w-full rounded-2xl p-6 shadow-2xl border-2 border-cyan-500 max-h-[90vh] overflow-y-auto">
            <h3 className="font-serif font-bold text-lg text-white mb-4 border-b border-[#23355D] pb-2">Edit Program Details</h3>
            <form onSubmit={handleEditSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Program Name *</label>
                <input type="text" required value={editProg.title} onChange={(e) => setEditProg({ ...editProg, title: e.target.value })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold" />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Description</label>
                <textarea rows={2} value={editProg.description} onChange={(e) => setEditProg({ ...editProg, description: e.target.value })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Date *</label>
                  <input type="date" required value={editProg.event_date} onChange={(e) => setEditProg({ ...editProg, event_date: e.target.value })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Number of Days *</label>
                  <input type="number" min={1} required value={editProg.number_of_days} onChange={(e) => setEditProg({ ...editProg, number_of_days: parseInt(e.target.value) || 1 })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Start Time</label>
                  <input type="text" value={editProg.start_time} onChange={(e) => setEditProg({ ...editProg, start_time: e.target.value })} placeholder="10:00 AM" className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">End Time</label>
                  <input type="text" value={editProg.end_time} onChange={(e) => setEditProg({ ...editProg, end_time: e.target.value })} placeholder="01:00 PM" className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Venue *</label>
                <input type="text" required value={editProg.venue} onChange={(e) => setEditProg({ ...editProg, venue: e.target.value })} className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
              </div>

              {/* PROGRAM BANNER PHOTO UPLOAD (EDIT MODAL) */}
              <div>
                <label className="block font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Image size={14} className="text-cyan-400" /> Program Banner / Photo <span className="text-slate-500 font-normal">(Optional)</span>
                </label>

                {!bannerPreview ? (
                  <div
                    onClick={() => bannerInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-cyan-500 rounded-xl p-4 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-[#162345] transition-all group"
                  >
                    <Upload size={24} className="text-cyan-400 group-hover:text-cyan-300" />
                    <p className="text-slate-400 text-[11px] font-semibold">Click to upload new program banner</p>
                    <p className="text-slate-500 text-[10px]">PNG, JPG, JPEG, GIF, WEBP — Max 10 MB</p>
                    <input
                      ref={bannerInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/gif,image/webp"
                      onChange={handleBannerChange}
                      className="hidden"
                    />
                  </div>
                ) : (
                  <div className="relative rounded-xl overflow-hidden border-2 border-cyan-500 shadow-lg">
                    <img
                      src={bannerPreview}
                      alt="Program Banner Preview"
                      className="w-full h-36 object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end justify-between p-3">
                      <span className="text-white text-[11px] font-bold truncate max-w-[200px]">{bannerFile ? bannerFile.name : 'Current Banner'}</span>
                      <button
                        type="button"
                        onClick={handleClearBanner}
                        className="bg-rose-600 hover:bg-rose-700 text-white rounded-full p-1 shadow cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => { setShowEditModal(false); handleClearBanner(); }} className="px-3 py-1.5 text-slate-400">Cancel</button>
                <button
                  type="submit"
                  disabled={bannerUploading}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl shadow flex items-center gap-2 disabled:opacity-60"
                >
                  {bannerUploading ? (
                    <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Saving...</>
                  ) : (
                    <>Save Changes</>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REQUIREMENT: CORRECTION REQUEST MODAL FOR SUBMITTED ATTENDANCE ONLY */}
      {showCorrectionModal && isSessionSubmitted && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-purple-500 space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <div>
                <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider block font-mono">OFFICIAL CORRECTION WORKFLOW</span>
                <h3 className="font-serif font-bold text-lg text-white">Request Attendance Correction</h3>
              </div>
              <button
                onClick={() => setShowCorrectionModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            {correctionFeedback && (
              <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                correctionFeedback.type === 'success'
                  ? 'bg-emerald-950/70 border border-emerald-600 text-emerald-300'
                  : 'bg-rose-950/70 border border-rose-600 text-rose-300'
              }`}>
                {correctionFeedback.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
                {correctionFeedback.text}
              </div>
            )}

            {submittedMembers.length === 0 ? (
              <div className="p-4 bg-amber-950/60 border border-amber-700 text-amber-300 rounded-xl text-xs space-y-2">
                <p className="font-bold">⚠️ No submitted student attendance records found.</p>
                <p className="text-slate-300">Correction requests are only available for submitted PRESENT or ABSENT records.</p>
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => setShowCorrectionModal(false)}
                    className="px-4 py-1.5 bg-[#162345] hover:bg-[#1E293B] text-white rounded-lg text-xs font-bold"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCorrectionSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-400 mb-1">Selected Program</label>
                  <p className="p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold">
                    {selectedEvent?.title} ({selectedEvent?.event_date})
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-300 mb-1">Select Student *</label>
                  <select
                    value={correctionStudentId}
                    onChange={(e) => {
                      const sid = parseInt(e.target.value);
                      setCorrectionStudentId(sid);
                      const rec = attendanceRecords.find(r => r.student_id === sid);
                      setCorrectionRequestedStatus(rec?.status === 'PRESENT' ? 'ABSENT' : 'PRESENT');
                    }}
                    required
                    className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                  >
                    {submittedMembers.map(m => {
                      const rec = attendanceRecords.find(r => r.student_id === m.id);
                      const isPending = pendingCorrections.some(p => p.student_id === m.id || p.roll_number === m.roll_number);
                      return (
                        <option key={m.id} value={m.id} disabled={isPending}>
                          {m.roll_number} - {m.student_name} (Current: {rec?.status || 'UNMARKED'}){isPending ? ' — [Pending Request]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-400 mb-1">Current Status</label>
                    <div className="p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-center font-bold">
                      <span className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
                        attendanceRecords.find(r => r.student_id === parseInt(correctionStudentId))?.status === 'PRESENT'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}>
                        {attendanceRecords.find(r => r.student_id === parseInt(correctionStudentId))?.status || 'UNMARKED'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">Requested Status *</label>
                    <select
                      value={correctionRequestedStatus}
                      onChange={(e) => setCorrectionRequestedStatus(e.target.value)}
                      className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                    >
                      <option value="PRESENT">PRESENT</option>
                      <option value="ABSENT">ABSENT</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-300 mb-1">Official Reason for Correction *</label>
                  <textarea
                    rows={3}
                    required
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    placeholder="e.g. Student was on medical duty during roll call / Clash with university lab exam..."
                    className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white placeholder-slate-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCorrectionModal(false)}
                    className="px-3.5 py-2 text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={correctionSubmitting}
                    className="px-5 py-2 bg-[#7C3AED] hover:bg-purple-700 text-white font-bold rounded-xl shadow border border-purple-400 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {correctionSubmitting ? (
                      <><span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Submitting...</>
                    ) : (
                      <><Send size={13} /> Submit to Coordinator</>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
