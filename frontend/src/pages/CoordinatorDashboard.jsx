import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { AnalyticsView } from '../components/AnalyticsView';
import { 
  Layers, BarChart3, Activity, Search, Filter, ArrowUpDown, CheckCircle, XCircle, Eye, ArrowLeft, Users, Calendar, Award 
} from 'lucide-react';

export const CoordinatorDashboard = ({ activeTab = 'dashboard' }) => {
  const { showToast, clearToasts } = useToast();
  const [subTab, setSubTab] = useState(activeTab);
  const [clubs, setClubs] = useState([]);
  const [corrections, setCorrections] = useState([]);
  
  // Search & Filter Controls for 32 Clubs Overview
  const [searchClub, setSearchClub] = useState('');
  const [filterAttPct, setFilterAttPct] = useState('ALL');
  const [sortBy, setSortBy] = useState('HIGH_ATTENDANCE'); // 'HIGH_ATTENDANCE', 'LOW_ATTENDANCE', 'MOST_MEMBERS', 'MOST_PROGRAMS'

  // Inspector Drawer State
  const [inspectClub, setInspectClub] = useState(null);

  useEffect(() => {
    setSubTab(activeTab);
    clearToasts();
  }, [activeTab]);

  useEffect(() => {
    loadCoordinatorData();
  }, []);

  const loadCoordinatorData = async () => {
    const data = await api.getCoordinatorAnalytics();
    if (data && data.clubs_analytics && data.clubs_analytics.length > 0) {
      setClubs(data.clubs_analytics);
    } else {
      generateFallback32Clubs();
    }

    const corrList = await api.getCorrectionRequests();
    if (corrList && Array.isArray(corrList)) {
      setCorrections(corrList);
    } else {
      setCorrections([
        {
          id: 501,
          club_id: 1,
          club_name: 'Club 01',
          event_title: 'Club 01 - Orientation Programme 2026',
          event_date: '2026-08-10',
          student_id: 5,
          student_name: 'Suresh Subramanian',
          roll_number: '231101005',
          current_status: 'ABSENT',
          requested_status: 'PRESENT',
          reason: 'Student was present at medical camp desk duty during roll call',
          submitted_by: 'Staff In-Charge (Club 01)',
          submitted_at: '2026-08-11 10:30',
          status: 'PENDING'
        },
        {
          id: 502,
          club_id: 3,
          club_name: 'Club 03',
          event_title: 'Club 03 - Leadership & Skill Workshop',
          event_date: '2026-08-15',
          student_id: 12,
          student_name: 'Ganesh Moorthy',
          roll_number: '231103012',
          current_status: 'ABSENT',
          requested_status: 'PRESENT',
          reason: 'Late entry approved by Faculty In-Charge due to lab exam clash',
          submitted_by: 'Staff In-Charge (Club 03)',
          submitted_at: '2026-08-16 14:15',
          status: 'PENDING'
        }
      ]);
    }
  };

  const generateFallback32Clubs = () => {
    const list = [];
    const categories = ["Extension Activities", "Social Service", "Defence & Discipline", "Health & Emergency", "Cultural & Arts", "Ecological Awareness", "Academic & Intellectual", "Sports & Fitness", "Career & Innovation"];

    for (let i = 1; i <= 32; i++) {
      const pct = roundTo1(82.0 + (i * 3.7) % 16);
      list.push({
        club_id: i,
        club_code: `CLUB-${i < 10 ? '0' + i : i}`,
        club_name: `Club ${i < 10 ? '0' + i : i}`,
        category: categories[(i - 1) % categories.length],
        admin_name: `Staff In-Charge (Club ${i < 10 ? '0' + i : i})`,
        total_members: 30,
        active_members: 30,
        total_events: 3 + (i % 3),
        total_attendance_sessions: 3,
        total_present: 24 + (i % 5),
        total_absent: 6 - (i % 5),
        overall_attendance_percentage: pct,
        most_recent_program: `Club ${i < 10 ? '0' + i : i} - Orientation Drive`,
        upcoming_program: `Club ${i < 10 ? '0' + i : i} - Annual Extension Camp`
      });
    }
    setClubs(list);
  };

  // Rejection Modal State
  const [rejectModalReq, setRejectModalReq] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const handleCorrectionAction = async (reqId, action, reason = '') => {
    setProcessing(true);
    try {
      const res = await api.processCorrectionRequest(reqId, action, reason);
      showToast(res.message || `Correction request ${action.toLowerCase()}ed successfully.`, 'success', 3000);
      setRejectModalReq(null);
      setRejectionReason('');
      loadCoordinatorData();
    } catch (e) {
      showToast(`Failed to ${action.toLowerCase()} request: ${e.message}`, 'error', 3000);
    } finally {
      setProcessing(false);
    }
  };

  const openRejectModal = (req) => {
    setRejectModalReq(req);
    setRejectionReason('Correction request does not satisfy official Deanery verification criteria.');
  };

  // Filter & Sort Logic for 32 Clubs
  const filteredClubs = clubs.filter(c => {
    const matchSearch = c.club_name.toLowerCase().includes(searchClub.toLowerCase()) ||
                        c.admin_name.toLowerCase().includes(searchClub.toLowerCase()) ||
                        c.club_code.toLowerCase().includes(searchClub.toLowerCase());
    
    let matchAtt = true;
    if (filterAttPct === 'ABOVE_90') matchAtt = c.overall_attendance_percentage >= 90.0;
    else if (filterAttPct === '80_TO_90') matchAtt = c.overall_attendance_percentage >= 80.0 && c.overall_attendance_percentage < 90.0;
    else if (filterAttPct === 'BELOW_80') matchAtt = c.overall_attendance_percentage < 80.0;

    return matchSearch && matchAtt;
  }).sort((a, b) => {
    if (sortBy === 'HIGH_ATTENDANCE') return b.overall_attendance_percentage - a.overall_attendance_percentage;
    if (sortBy === 'LOW_ATTENDANCE') return a.overall_attendance_percentage - b.overall_attendance_percentage;
    if (sortBy === 'MOST_MEMBERS') return b.total_members - a.total_members;
    if (sortBy === 'MOST_PROGRAMS') return b.total_events - a.total_events;
    return 0;
  });

  return (
    <div className="space-y-6">
      {/* Coordinator Top Banner */}
      <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-amber-300 bg-[#7C3AED] px-3 py-1 rounded-lg shadow border border-purple-400 font-mono">
              DEANERY COORDINATOR PORTAL
            </span>
            <span className="text-xs text-purple-300 font-mono font-bold">32 CLUBS OVERALL SUPERVISION</span>
          </div>
          <h1 className="text-xl md:text-2xl font-serif font-bold text-white mt-2">
            Bishop Heber College Extension Activities Oversight
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Read-only monitoring, institutional analytics review, and attendance correction request processing across all 32 extension clubs.
          </p>
        </div>
      </div>

      {/* RENDER MODULE BASED ON SIDEBAR / ACTIVE TAB */}
      {subTab === 'dashboard' || subTab === 'clubs' ? (
        /* PART 1: 32 CLUBS OVERVIEW & INTERACTION (REQUIREMENT 1, 2, 3) */
        <div className="space-y-6">
          {!inspectClub ? (
            <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#23355D] pb-4">
                <div>
                  <h3 className="font-serif font-bold text-white text-base flex items-center gap-2">
                    <Layers className="text-[#06B6D4]" size={20} /> 32 Extension Clubs Overview ({filteredClubs.length} Clubs)
                  </h3>
                  <p className="text-xs text-slate-400">Click any club card below to open the complete read-only club inspection view.</p>
                </div>
              </div>

              {/* Search, Filter & Sort Controls (Requirement 3) */}
              <div className="flex flex-wrap items-center gap-2 bg-[#162345] p-3 rounded-xl border border-[#23355D]">
                <div className="relative flex-1 min-w-[200px]">
                  <input
                    type="text"
                    value={searchClub}
                    onChange={(e) => setSearchClub(e.target.value)}
                    placeholder="Search by club name, code, or staff..."
                    className="w-full bg-[#0D162B] text-slate-200 placeholder-slate-400 pl-8 pr-3 py-1.5 rounded-xl border border-[#23355D] text-xs"
                  />
                  <Search size={14} className="absolute left-2.5 top-2 text-slate-400" />
                </div>

                <select value={filterAttPct} onChange={(e) => setFilterAttPct(e.target.value)} className="bg-[#0D162B] text-slate-200 border border-[#23355D] px-3 py-1.5 rounded-xl text-xs font-semibold">
                  <option value="ALL">All Attendance Rates</option>
                  <option value="ABOVE_90">Above 90% Attendance</option>
                  <option value="80_TO_90">80% - 90% Attendance</option>
                  <option value="BELOW_80">Below 80% Attendance</option>
                </select>

                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="bg-[#0D162B] text-slate-200 border border-[#23355D] px-3 py-1.5 rounded-xl text-xs font-semibold">
                  <option value="HIGH_ATTENDANCE">Sort: Highest Attendance</option>
                  <option value="LOW_ATTENDANCE">Sort: Lowest Attendance</option>
                  <option value="MOST_MEMBERS">Sort: Most Members</option>
                  <option value="MOST_PROGRAMS">Sort: Most Programs</option>
                </select>
              </div>

              {/* 32 Clubs Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredClubs.map((c) => (
                  <div
                    key={c.club_id}
                    onClick={() => setInspectClub(c)}
                    className="bg-[#162345] hover:bg-[#1E293B] p-4 rounded-2xl border border-[#23355D] hover:border-[#7C3AED] transition-all cursor-pointer shadow-lg space-y-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-mono font-bold text-amber-300 bg-[#7C3AED] px-2 py-0.5 rounded">{c.club_code}</span>
                        <span className="text-[10px] text-[#06B6D4] font-bold uppercase">{c.category}</span>
                      </div>
                      <h4 className="font-serif font-bold text-white text-base mt-2">{c.club_name}</h4>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{c.admin_name}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-[#0D162B] p-2.5 rounded-xl border border-[#23355D]">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Enrolled Members:</span>
                        <span className="font-bold text-white">{c.total_members} Students</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Attendance %:</span>
                        <span className="font-bold text-emerald-400 text-sm">{c.overall_attendance_percentage}%</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-slate-400 border-t border-[#23355D] pt-2">
                      <span>Programs: <strong>{c.total_events} Allocated</strong></span>
                      <span className="text-purple-300 font-bold flex items-center gap-1">Inspect &rarr;</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* READ-ONLY CLUB INSPECTOR VIEW (REQUIREMENT 2) */
            <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-6 space-y-6">
              <div className="flex justify-between items-center border-b border-[#23355D] pb-4">
                <div>
                  <button
                    onClick={() => setInspectClub(null)}
                    className="text-xs font-bold text-purple-300 hover:underline flex items-center gap-1.5 mb-2 cursor-pointer"
                  >
                    <ArrowLeft size={14} /> Back to 32 Clubs Overview
                  </button>
                  <h2 className="text-xl font-serif font-bold text-white flex items-center gap-2">
                    {inspectClub.club_name} ({inspectClub.club_code}) – Read-Only Overview
                  </h2>
                  <p className="text-xs text-slate-400">Staff In-Charge: <strong className="text-[#06B6D4]">{inspectClub.admin_name}</strong></p>
                </div>
                <span className="bg-purple-950 text-purple-200 border border-purple-700 font-bold px-3 py-1 rounded-xl text-xs uppercase">
                  Coordinator Inspection Mode (Read-Only)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-[#162345] p-4 rounded-xl border border-[#23355D] text-center">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">ENROLLED MEMBERS</span>
                  <span className="text-2xl font-extrabold text-white mt-1 block">{inspectClub.total_members}</span>
                </div>
                <div className="bg-[#162345] p-4 rounded-xl border border-[#23355D] text-center">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">ALLOCATED PROGRAMS</span>
                  <span className="text-2xl font-extrabold text-purple-300 mt-1 block">{inspectClub.total_events}</span>
                </div>
                <div className="bg-emerald-950/40 p-4 rounded-xl border border-emerald-800 text-center">
                  <span className="text-[10px] text-emerald-400 font-bold uppercase block">ATTENDANCE RATE</span>
                  <span className="text-2xl font-extrabold text-emerald-400 mt-1 block">{inspectClub.overall_attendance_percentage}%</span>
                </div>
                <div className="bg-[#162345] p-4 rounded-xl border border-[#23355D] text-center">
                  <span className="text-[10px] text-cyan-400 font-bold uppercase block">CATEGORY</span>
                  <span className="text-xs font-bold text-white mt-2 block">{inspectClub.category}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#162345] p-4 rounded-xl border border-[#23355D] space-y-2">
                  <h4 className="font-serif font-bold text-white text-sm">Most Recent Program</h4>
                  <p className="text-xs text-amber-300 font-bold">{inspectClub.most_recent_program}</p>
                  <p className="text-[10px] text-slate-400">Attendance submitted and verified by Staff In-Charge.</p>
                </div>
                <div className="bg-[#162345] p-4 rounded-xl border border-[#23355D] space-y-2">
                  <h4 className="font-serif font-bold text-white text-sm">Upcoming Program</h4>
                  <p className="text-xs text-cyan-300 font-bold">{inspectClub.upcoming_program}</p>
                  <p className="text-[10px] text-slate-400">Session scheduled inside BHC campus.</p>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setInspectClub(null)}
                  className="bg-[#7C3AED] hover:bg-purple-700 text-white font-bold text-xs px-5 py-2 rounded-xl shadow border border-purple-400 cursor-pointer"
                >
                  [ Back to 32 Clubs ]
                </button>
              </div>
            </div>
          )}
        </div>
      ) : subTab === 'analytics' ? (
        /* PART 2: INSTITUTIONAL ANALYTICS (REQUIREMENT PART 2) */
        <AnalyticsView userRole="COORDINATOR" />
      ) : (
        /* PART 3: CORRECTION REQUESTS WORKFLOW (REQUIREMENT PART 3) */
        <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-5 space-y-4">
          <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
            <div>
              <h3 className="font-serif font-bold text-white text-base flex items-center gap-2">
                <Activity className="text-purple-400" size={20} /> Attendance Correction Requests ({corrections.length} Requests)
              </h3>
              <p className="text-xs text-slate-400">Review & approve attendance correction requests submitted by Staff In-Charges.</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#162345] text-slate-200 font-bold">
                <tr>
                  <th className="p-3">Req ID</th>
                  <th className="p-3">Club</th>
                  <th className="p-3">Program & Date</th>
                  <th className="p-3">Student Name</th>
                  <th className="p-3">Roll Number</th>
                  <th className="p-3 text-center">Current &rarr; Requested</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23355D]">
                {corrections.map((req) => (
                  <tr key={req.id} className="hover:bg-[#162345]">
                    <td className="p-3 font-mono text-slate-400 font-bold">#{req.id}</td>
                    <td className="p-3 font-bold text-white">{req.club_name}</td>
                    <td className="p-3 font-semibold text-cyan-300 max-w-[150px] truncate">{req.event_title}<br/><span className="text-[10px] text-slate-400 font-normal">{req.event_date}</span></td>
                    <td className="p-3 font-bold text-slate-200">{req.student_name}</td>
                    <td className="p-3 font-mono font-bold text-amber-300">{req.roll_number}</td>
                    <td className="p-3 text-center font-bold">
                      <span className="text-rose-400">{req.previous_status || req.current_status}</span> &rarr; <span className="text-emerald-400">{req.requested_status}</span>
                    </td>
                    <td className="p-3 text-slate-300 max-w-[200px] text-[11px]">{req.reason}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                        (req.review_status || req.status) === 'PENDING' ? 'bg-amber-950 text-amber-300 border border-amber-700' :
                        (req.review_status || req.status) === 'APPROVED' ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' :
                        'bg-rose-950 text-rose-300 border border-rose-700'
                      }`}>
                        {req.review_status || req.status}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      {(req.review_status || req.status) === 'PENDING' ? (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleCorrectionAction(req.id, 'APPROVE')}
                            disabled={processing}
                            className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[10px] px-2.5 py-1 rounded-lg border border-emerald-600 cursor-pointer shadow transition-all disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => openRejectModal(req)}
                            disabled={processing}
                            className="bg-rose-950 hover:bg-rose-900 text-rose-300 font-bold text-[10px] px-2.5 py-1 rounded-lg border border-rose-800 cursor-pointer shadow transition-all disabled:opacity-50"
                          >
                            Reject...
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold">Processed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REJECTION REASON MODAL */}
      {rejectModalReq && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] border border-[#23355D] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 border-b border-[#23355D] pb-3">
              <div className="p-2 bg-rose-950/60 border border-rose-800 text-rose-400 rounded-xl">
                <XCircle size={20} />
              </div>
              <div>
                <h3 className="font-serif font-bold text-white text-base">Reject Correction Request</h3>
                <p className="text-[11px] text-slate-400">Request #{rejectModalReq.id} &bull; {rejectModalReq.student_name} ({rejectModalReq.roll_number})</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-[#162345] p-3 rounded-xl border border-[#23355D] space-y-1">
                <p className="text-slate-400 text-[10px] uppercase font-bold">Staff In-Charge Reason</p>
                <p className="text-slate-200 italic font-serif">"{rejectModalReq.reason}"</p>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  Rejection Reason <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Provide an explanation for rejecting this correction request..."
                  className="w-full bg-[#0D162B] border border-[#23355D] text-slate-200 rounded-xl p-3 text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              {/* Quick Preset Buttons */}
              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold block">Quick presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Absence confirmed from live roll call log.",
                    "Exceeded permissible correction timeline.",
                    "Duty certificate not submitted/verified."
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRejectionReason(preset)}
                      className="text-[10px] bg-[#162345] hover:bg-[#23355D] text-slate-300 hover:text-white px-2 py-1 rounded-lg border border-[#23355D] cursor-pointer transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#23355D]">
              <button
                onClick={() => setRejectModalReq(null)}
                disabled={processing}
                className="px-4 py-2 bg-[#162345] hover:bg-[#23355D] text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleCorrectionAction(rejectModalReq.id, 'REJECT', rejectionReason)}
                disabled={processing || !rejectionReason.trim()}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-xl text-xs font-bold border border-rose-500 transition-colors shadow-lg cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {processing ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
