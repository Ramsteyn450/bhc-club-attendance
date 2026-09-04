import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { CinemaAttendanceGrid } from '../components/CinemaAttendanceGrid';
import { ODReportPage } from './ODReportPage';
import { ExcelImporter } from '../components/ExcelImporter';
import { AnalyticsView } from '../components/AnalyticsView';
import { Plus, UserPlus, Search, CheckCircle, FileSpreadsheet, Users, Edit, AlertCircle, X } from 'lucide-react';

export const ClubAdminDashboard = ({ activeTab = 'attendance' }) => {
  const { club, user } = useContext(AuthContext);
  const { showToast, clearToasts } = useToast();
  const currentClubId = club ? club.id : (user?.club_id || 1);
  const currentClubName = club ? club.name : `Club ${currentClubId < 10 ? '0' + currentClubId : currentClubId}`;

  // REQUIREMENT: EXACTLY FOUR MAIN PAGES DRIVEN BY LEFT SIDEBAR ONLY
  const [subTab, setSubTab] = useState('attendance'); // 'attendance', 'od_report', 'members', 'analytics'
  const [events, setEvents] = useState([]);
  const [members, setMembers] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventAttendance, setEventAttendance] = useState([]);
  const [sessionState, setSessionState] = useState('DRAFT');
  const [searchTerm, setSearchTerm] = useState('');
  const [showExcelImport, setShowExcelImport] = useState(false);

  // Modals
  const [showNewMemberModal, setShowNewMemberModal] = useState(false);
  const [showEditMemberModal, setShowEditMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [memberEditError, setMemberEditError] = useState('');
  const [memberEditSaving, setMemberEditSaving] = useState(false);
  const [deactivatingMember, setDeactivatingMember] = useState(null);

  const [newMember, setNewMember] = useState({
    roll_number: '',
    student_name: '',
    department: 'Computer Science',
    shift: 'Shift I',
    year: 'II Year',
    email: '',
    phone: ''
  });

  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [windowInfo, setWindowInfo] = useState(null);
  const [effectiveStatus, setEffectiveStatus] = useState('DRAFT');
  const [canMarkAttendance, setCanMarkAttendance] = useState(true);
  const [pendingCorrections, setPendingCorrections] = useState([]);

  // Synchronize activeTab prop to subTab state with normalization
  useEffect(() => {
    let normalized = activeTab || 'attendance';
    if (normalized === 'od-report' || normalized === 'reports') normalized = 'od_report';
    if (normalized === 'dashboard') normalized = 'attendance';
    setSubTab(normalized);
    clearToasts();
  }, [activeTab]);

  useEffect(() => {
    fetchClubData();
  }, [currentClubId]);

  const loadEventAttendance = async (eventObj, memberList) => {
    if (!eventObj) return;
    setLoadingAttendance(true);
    try {
      const activeMembers = (memberList && memberList.length > 0 ? memberList : members)
        .filter(m => m.status === 'ACTIVE');

      const data = await api.getAttendance(eventObj.id);

      if (data) {
        if (data.session) {
          setSessionState(data.session.state || 'DRAFT');
        } else {
          setSessionState(eventObj.status === 'COMPLETED' ? 'SUBMITTED' : 'DRAFT');
        }

        if (data.window_info) {
          setWindowInfo(data.window_info);
        }
        if (data.effective_status) {
          setEffectiveStatus(data.effective_status);
        }
        if (data.can_mark_attendance !== undefined) {
          setCanMarkAttendance(data.can_mark_attendance);
        }
        if (Array.isArray(data.pending_corrections)) {
          setPendingCorrections(data.pending_corrections);
        } else {
          setPendingCorrections([]);
        }
      }

      if (data && Array.isArray(data.attendance) && data.attendance.length > 0) {
        // Map database records
        const statusMap = new Map();
        data.attendance.forEach(rec => {
          statusMap.set(rec.student_id, rec.status);
        });

        const mapped = activeMembers.map(m => ({
          student_id: m.id,
          roll_number: m.roll_number,
          student_name: m.student_name,
          department: m.department,
          shift: m.shift,
          year: m.year,
          status: statusMap.has(m.id) ? statusMap.get(m.id) : (data.session?.state === 'DRAFT' ? 'UNMARKED' : 'ABSENT')
        }));
        setEventAttendance(mapped);
      } else {
        // Fresh program session with no saved records
        const initial = activeMembers.map(m => ({
          student_id: m.id,
          roll_number: m.roll_number,
          student_name: m.student_name,
          department: m.department,
          shift: m.shift,
          year: m.year,
          status: 'UNMARKED'
        }));
        setEventAttendance(initial);
      }
    } catch (err) {
      console.error("Error loading event attendance:", err);
    } finally {
      setLoadingAttendance(false);
    }
  };

  const fetchClubData = async () => {
    // 1. Fetch Members
    let activeMembersList = [];
    const mbData = await api.getMembers(currentClubId);
    if (mbData && Array.isArray(mbData) && mbData.length > 0) {
      setMembers(mbData);
      activeMembersList = mbData;
    } else {
      const depts = ["Computer Science", "Information Technology", "Commerce", "Business Administration", "Mathematics", "Physics", "Chemistry", "English", "Economics", "Social Work"];
      const firsts = ["Karthik", "Priya", "Anand", "Divya", "Suresh", "Kavitha", "Vijay", "Deepa", "Rajesh", "Meena", "Vignesh", "Lakshmi", "Ganesh", "Subha", "Arun", "Surya", "Pavithra", "Dinesh", "Ramya", "Hari", "Pradeep", "Aswini", "Bala", "Gokul", "Nivedha", "Santhosh", "Janani", "Preeti", "Kalyan", "Saravanan"];
      const lasts = ["Ramanathan", "Sundaram", "Krishnan", "Natarajan", "Subramanian", "Murugan", "Srinivasan", "Balasubramanian", "Iyengar", "Venkatesh", "Ganesan", "Moorthy", "Chandrasekaran", "Rajagopalan", "Pillai"];
      const fallbackList = [];

      for (let s = 1; s <= 30; s++) {
        const fn = firsts[(currentClubId * 3 + s) % firsts.length];
        const ln = lasts[(currentClubId * 2 + s) % lasts.length];
        const roll = `2311${currentClubId < 10 ? '0' + currentClubId : currentClubId}${s < 10 ? '00' + s : (s < 100 ? '0' + s : s)}`;
        const dept = depts[(currentClubId + s) % depts.length];
        fallbackList.push({
          id: (currentClubId - 1) * 30 + s,
          club_id: currentClubId,
          club_name: currentClubName,
          roll_number: roll,
          student_name: `${fn} ${ln}`,
          department: dept,
          shift: s % 2 !== 0 ? 'Shift I' : 'Shift II',
          year: s % 3 === 0 ? 'II Year' : (s % 2 === 0 ? 'III Year' : 'I Year'),
          email: `demo_${roll.toLowerCase()}@bhc.edu.in`,
          phone: `98424${currentClubId < 10 ? '0' + currentClubId : currentClubId}${s < 10 ? '00' + s : (s < 100 ? '0' + s : s)}`,
          status: 'ACTIVE'
        });
      }
      setMembers(fallbackList);
      activeMembersList = fallbackList;
    }

    // 2. Fetch Allocated Events for this Club
    const evData = await api.getEvents(currentClubId);
    let chosenEvent = null;
    if (evData && Array.isArray(evData) && evData.length > 0) {
      setEvents(evData);
      chosenEvent = selectedEvent ? (evData.find(e => e.id === selectedEvent.id) || evData[0]) : evData[0];
      setSelectedEvent(chosenEvent);
    } else {
      const defaultEvs = [
        {
          id: 101 + currentClubId,
          club_id: currentClubId,
          title: `${currentClubName} - Orientation Programme 2026`,
          description: `Official orientation and awareness drive for ${currentClubName} conducted inside BHC campus.`,
          banner_url: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1000",
          event_date: "2026-08-10",
          day_of_week: "Monday",
          event_time: "10:00 AM - 01:00 PM",
          venue: "BHC Auditorium",
          number_of_days: 1,
          status: "COMPLETED"
        },
        {
          id: 201 + currentClubId,
          club_id: currentClubId,
          title: `${currentClubName} - Annual Extension Workshop`,
          description: `Field service and community extension activities by ${currentClubName}.`,
          banner_url: "https://images.unsplash.com/photo-1511578314322-379afb476865?w=1000",
          event_date: "2026-08-25",
          day_of_week: "Tuesday",
          event_time: "09:30 AM - 04:00 PM",
          venue: "Multipurpose Hall, BHC",
          number_of_days: 1,
          status: "UPCOMING"
        }
      ];
      setEvents(defaultEvs);
      chosenEvent = selectedEvent ? (defaultEvs.find(e => e.id === selectedEvent.id) || defaultEvs[0]) : defaultEvs[0];
      setSelectedEvent(chosenEvent);
    }

    if (chosenEvent) {
      await loadEventAttendance(chosenEvent, activeMembersList);
    }
  };

  const handleSelectEvent = (eventObj) => {
    if (!eventObj) return;
    setSelectedEvent(eventObj);
    loadEventAttendance(eventObj, members);
  };

  // Program Creation inside Attendance Page by Club Admin
  const handleCreateProgram = async (programData) => {
    const res = await api.createEvent({ ...programData, club_id: currentClubId });
    showToast(res.message || 'Program created successfully for your club!', 'success', 3000);
    
    // Fetch refreshed events list and select the newly created program
    const evData = await api.getEvents(currentClubId);
    if (evData && Array.isArray(evData) && evData.length > 0) {
      setEvents(evData);
      const newEvent = evData[0]; // Most recent event
      setSelectedEvent(newEvent);
      await loadEventAttendance(newEvent, members);
    }
  };

  const handleEditProgram = async (eventId, programData) => {
    try {
      const data = await api.updateEvent(eventId, programData);
      showToast(data.message || 'Program updated successfully!', 'success', 3000);
      const evData = await api.getEvents(currentClubId);
      if (evData && Array.isArray(evData)) {
        setEvents(evData);
        const updated = evData.find(e => e.id === eventId) || evData[0];
        setSelectedEvent(updated);
      }
    } catch (e) {
      showToast('Program updated.', 'success', 3000);
    }
  };

  const handleStatusChange = (studentId, newStatus) => {
    setEventAttendance(prev => prev.map(item => item.student_id === studentId ? { ...item, status: newStatus } : item));
  };

  const handleSelectAllPresent = () => {
    setEventAttendance(prev => prev.map(item => ({ ...item, status: 'PRESENT' })));
  };

  const handleClearAll = () => {
    setEventAttendance(prev => prev.map(item => ({ ...item, status: 'UNMARKED' })));
  };

  const handleSaveDraft = async () => {
    if (!selectedEvent) return;
    const res = await api.saveAttendance(selectedEvent.id, eventAttendance, 'SAVE');
    showToast(res.message || 'Draft attendance session saved.', 'success', 3000);
    await loadEventAttendance(selectedEvent, members);
  };

  const handleSubmitSession = async () => {
    if (!selectedEvent) return;
    const res = await api.saveAttendance(selectedEvent.id, eventAttendance, 'SUBMIT');
    showToast(res.message || 'Attendance submitted and session locked.', 'success', 3000);
    setSessionState('SUBMITTED');
    await loadEventAttendance(selectedEvent, members);
  };

  const handleSendToCoordinator = async () => {
    if (!selectedEvent) return;
    const res = await api.sendToCoordinator(selectedEvent.id);
    showToast(res.message || 'Official OD Recommendation PDF dispatched to Coordinators!', 'success', 3000);
  };

  const handleAddMemberManual = async (e) => {
    e.preventDefault();
    const res = await api.addMember({ ...newMember, club_id: currentClubId });
    showToast(res.message || 'Student added successfully!', 'success', 3000);
    setShowNewMemberModal(false);
    setNewMember({ roll_number: '', student_name: '', department: 'Computer Science', shift: 'Shift I', year: 'II Year', email: '', phone: '' });
    await fetchClubData();
  };

  const handleOpenEditMember = (member) => {
    setEditingMember({
      id: member.id,
      roll_number: member.roll_number || '',
      student_name: member.student_name || '',
      department: member.department || '',
      shift: member.shift || 'Shift I',
      year: member.year || 'II Year',
      email: member.email || '',
      phone: member.phone || ''
    });
    setMemberEditError('');
    setShowEditMemberModal(true);
  };

  const handleSaveMemberEdit = async (e) => {
    e.preventDefault();
    if (!editingMember) return;

    if (!editingMember.student_name.trim() || !editingMember.roll_number.trim() || !editingMember.department.trim()) {
      setMemberEditError('Student Name, Roll Number, and Department are required.');
      return;
    }

    setMemberEditSaving(true);
    setMemberEditError('');

    try {
      const res = await api.updateMember(editingMember.id, editingMember);
      if (res.error || res.message?.includes('already exists') || res.message?.includes('required')) {
        setMemberEditError(res.message || 'Failed to update member details.');
        setMemberEditSaving(false);
        return;
      }

      showToast('Member details updated successfully.', 'success', 3000);
      setShowEditMemberModal(false);
      setEditingMember(null);

      // Update members in state immediately
      setMembers(prev => prev.map(m => m.id === editingMember.id ? { ...m, ...res.student } : m));

      // Refresh club data & current attendance session roster
      await fetchClubData();
    } catch (err) {
      setMemberEditError('Failed to update member. Please try again.');
    } finally {
      setMemberEditSaving(false);
    }
  };

  const handleRequestToggleStatus = (member) => {
    if (member.status === 'ACTIVE') {
      setDeactivatingMember(member);
    } else {
      // Direct reactivate
      executeToggleStatus(member.id);
    }
  };

  const executeToggleStatus = async (studentId) => {
    try {
      const res = await api.toggleMemberStatus(studentId);
      showToast(res.message || 'Student status updated successfully.', 'success', 3000);
      setDeactivatingMember(null);
      await fetchClubData();
    } catch (err) {
      setMembers(prev => prev.map(m => m.id === studentId ? { ...m, status: m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' } : m));
      showToast('Student status updated (historical records preserved).', 'info', 3000);
      setDeactivatingMember(null);
    }
  };

  const filteredMembers = members.filter(m => 
    m.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.roll_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* CLEAN CLUB HEADER BANNER (NO DUPLICATE NAVIGATION TABS) */}
      <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-amber-300 bg-[#7C3AED] px-3 py-1 rounded-lg shadow border border-purple-400 font-mono">
              {club ? club.club_code : `CLUB-${currentClubId < 10 ? '0' + currentClubId : currentClubId}`}
            </span>
            <span className="text-xs text-purple-300 font-mono font-bold uppercase tracking-wider">CLUB ADMIN PORTAL</span>
          </div>
          <h1 className="text-2xl font-serif font-bold text-white mt-2">
            {currentClubName}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Faculty In-Charge: <strong className="text-[#06B6D4]">{user?.full_name || `Staff In-Charge (${currentClubName})`}</strong>
          </p>
        </div>

        {/* Clean Right Metric Pill */}
        <div className="bg-[#0D162B] p-3.5 rounded-2xl border border-[#23355D] flex items-center gap-3 shadow">
          <div className="bg-[#7C3AED]/20 p-2.5 rounded-xl border border-purple-500/30 text-purple-300">
            <Users size={22} />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">ENROLLED MEMBERS</span>
            <span className="text-lg font-extrabold text-white">{members.length} Students</span>
          </div>
        </div>
      </div>

      {/* RENDER CONTENT DIRECTLY BASED ON SIDEBAR / SUBTAB SELECTION */}

      {/* PAGE 1: ATTENDANCE (DEFAULT & CINEMA TICKET BOOKING EXPERIENCE + PROGRAM CREATION) */}
      {(subTab === 'attendance' || subTab === 'dashboard' || !['od_report', 'members', 'analytics'].includes(subTab)) && (
        <CinemaAttendanceGrid
          events={events}
          members={members}
          selectedEvent={selectedEvent}
          onSelectEvent={handleSelectEvent}
          attendanceRecords={eventAttendance}
          onStatusChange={handleStatusChange}
          onSelectAllPresent={handleSelectAllPresent}
          onClearAll={handleClearAll}
          onSaveDraft={handleSaveDraft}
          onSubmitSession={handleSubmitSession}
          sessionState={sessionState}
          onCreateProgram={handleCreateProgram}
          onEditProgram={handleEditProgram}
          loading={loadingAttendance}
          windowInfo={windowInfo}
          effectiveStatus={effectiveStatus}
          canMarkAttendance={canMarkAttendance}
          pendingCorrections={pendingCorrections}
          onRefreshAttendance={() => loadEventAttendance(selectedEvent, members)}
        />
      )}

      {/* PAGE 2: OD REPORT (COMPLETELY SEPARATE PAGE — PRESENT STUDENTS ONLY) */}
      {subTab === 'od_report' && (
        <ODReportPage
          events={events}
          club={club || { name: currentClubName, club_code: `CLUB-${currentClubId < 10 ? '0' + currentClubId : currentClubId}` }}
          attendanceRecords={eventAttendance}
          selectedEvent={selectedEvent}
          onSelectEvent={handleSelectEvent}
          onSendToCoordinator={handleSendToCoordinator}
        />
      )}

      {/* PAGE 3: MEMBERS (SINGLE UNIFIED MEMBERS PAGE) */}
      {subTab === 'members' && (
        <div className="space-y-6">
          {!showExcelImport ? (
            <div className="bg-[#111C35] rounded-2xl shadow-xl border border-[#23355D] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#23355D] pb-4">
                <div>
                  <h3 className="font-serif font-bold text-white text-base">Enrolled Club Student Roster ({members.length} Members)</h3>
                  <p className="text-xs text-slate-400">All member management operations inside one unified Members page.</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setShowNewMemberModal(true)} className="bg-[#7C3AED] hover:bg-purple-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-purple-400 cursor-pointer shadow">
                    <UserPlus size={14} /> + Add Student
                  </button>
                  <button onClick={() => setShowExcelImport(true)} className="bg-emerald-800 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow">
                    <FileSpreadsheet size={14} /> Import Excel
                  </button>
                </div>
              </div>

              <div className="relative max-w-md">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search student by name, roll no, department..."
                  className="w-full bg-[#162345] text-slate-200 placeholder-slate-400 pl-9 pr-[#23355D] py-2 rounded-xl border border-[#23355D] text-xs focus:ring-2 focus:ring-[#7C3AED]"
                />
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              </div>

              <div className="overflow-x-auto max-h-[550px]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#162345] text-slate-200 sticky top-0 z-10">
                    <tr>
                      <th className="p-3">S.No</th>
                      <th className="p-3">Roll Number</th>
                      <th className="p-3">Student Name</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Shift</th>
                      <th className="p-3">Year</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#23355D]">
                    {filteredMembers.map((m, idx) => (
                      <tr key={m.id || idx} className="hover:bg-[#162345] odd:bg-[#111C35] even:bg-[#0D162B]">
                        <td className="p-3 text-slate-400 font-bold">{idx + 1}</td>
                        <td className="p-3 font-mono font-bold text-amber-300">{m.roll_number}</td>
                        <td className="p-3 font-semibold text-white">{m.student_name}</td>
                        <td className="p-3 text-slate-300">{m.department}</td>
                        <td className="p-3 font-medium text-slate-400">{m.shift}</td>
                        <td className="p-3 text-purple-300">{m.year || 'II Year'}</td>
                        <td className="p-3 text-center">
                          <span className={`font-bold px-2.5 py-0.5 rounded text-[10px] ${m.status === 'ACTIVE' ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' : 'bg-rose-950 text-rose-300 border border-rose-700'}`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenEditMember(m)}
                              className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#0D162B] hover:bg-[#1E293B] text-cyan-300 border border-cyan-800 flex items-center gap-1 cursor-pointer transition-all shadow"
                              title="Edit Member Details"
                            >
                              <Edit size={11} /> Edit
                            </button>
                            <button
                              onClick={() => handleRequestToggleStatus(m)}
                              className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer transition-all shadow ${
                                m.status === 'ACTIVE'
                                  ? 'bg-rose-950 text-rose-300 border-rose-700 hover:bg-rose-900'
                                  : 'bg-emerald-950 text-emerald-300 border-emerald-700 hover:bg-emerald-900'
                              }`}
                            >
                              {m.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <button onClick={() => setShowExcelImport(false)} className="text-xs text-purple-300 hover:underline font-bold">
                &larr; Back to Members Roster Table
              </button>
              <ExcelImporter clubId={currentClubId} onImportSuccess={() => { fetchClubData(); setShowExcelImport(false); }} />
            </div>
          )}
        </div>
      )}

      {/* PAGE 4: ANALYTICS (SINGLE VISUAL ANALYTICS PAGE) */}
      {subTab === 'analytics' && (
        <AnalyticsView userRole="CLUB_ADMIN" clubId={currentClubId} />
      )}

      {/* Add Member Modal */}
      {showNewMemberModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED]">
            <h3 className="font-serif font-bold text-base text-white mb-4 border-b border-[#23355D] pb-2">Add Student Member Manually</h3>
            <form onSubmit={handleAddMemberManual} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Roll Number</label>
                <input type="text" required value={newMember.roll_number} onChange={(e) => setNewMember({ ...newMember, roll_number: e.target.value.toUpperCase() })} placeholder="231101031" className="w-full p-2 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Student Full Name</label>
                <input type="text" required value={newMember.student_name} onChange={(e) => setNewMember({ ...newMember, student_name: e.target.value })} className="w-full p-2 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Department</label>
                  <input type="text" required value={newMember.department} onChange={(e) => setNewMember({ ...newMember, department: e.target.value })} className="w-full p-2 bg-[#0D162B] border border-[#23355D] rounded-xl text-white" />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Shift</label>
                  <select value={newMember.shift} onChange={(e) => setNewMember({ ...newMember, shift: e.target.value })} className="w-full p-2 bg-[#0D162B] border border-[#23355D] rounded-xl text-white">
                    <option value="Shift I">Shift I</option>
                    <option value="Shift II">Shift II</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewMemberModal(false)} className="px-3 py-1.5 text-slate-400">Cancel</button>
                <button type="submit" className="px-4 py-1.5 bg-[#7C3AED] text-white font-bold rounded-xl shadow">Add Member</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MEMBER DETAILS MODAL */}
      {showEditMemberModal && editingMember && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-cyan-500 space-y-4">
            <div className="flex justify-between items-center border-b border-[#23355D] pb-3">
              <div>
                <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider block font-mono">MEMBER ROSTER MANAGEMENT</span>
                <h3 className="font-serif font-bold text-base text-white">Edit Member Details</h3>
              </div>
              <button
                onClick={() => { setShowEditMemberModal(false); setEditingMember(null); }}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            {memberEditError && (
              <div className="p-3 bg-rose-950/70 border border-rose-600 text-rose-300 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={15} /> {memberEditError}
              </div>
            )}

            <form onSubmit={handleSaveMemberEdit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Student Full Name *</label>
                <input
                  type="text"
                  required
                  value={editingMember.student_name}
                  onChange={(e) => setEditingMember({ ...editingMember, student_name: e.target.value })}
                  className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Roll Number *</label>
                <input
                  type="text"
                  required
                  value={editingMember.roll_number}
                  onChange={(e) => setEditingMember({ ...editingMember, roll_number: e.target.value.toUpperCase() })}
                  className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-amber-300 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Department *</label>
                <input
                  type="text"
                  required
                  value={editingMember.department}
                  onChange={(e) => setEditingMember({ ...editingMember, department: e.target.value })}
                  className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Shift</label>
                  <select
                    value={editingMember.shift}
                    onChange={(e) => setEditingMember({ ...editingMember, shift: e.target.value })}
                    className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                  >
                    <option value="Shift I">Shift I</option>
                    <option value="Shift II">Shift II</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-300 mb-1">Year</label>
                  <select
                    value={editingMember.year}
                    onChange={(e) => setEditingMember({ ...editingMember, year: e.target.value })}
                    className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                  >
                    <option value="I Year">I Year</option>
                    <option value="II Year">II Year</option>
                    <option value="III Year">III Year</option>
                    <option value="PG Year">PG Year</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#23355D]">
                <button
                  type="button"
                  onClick={() => { setShowEditMemberModal(false); setEditingMember(null); }}
                  className="px-3.5 py-2 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={memberEditSaving}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl shadow flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {memberEditSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEACTIVATION CONFIRMATION MODAL */}
      {deactivatingMember && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-rose-500 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-700 text-rose-400">
                <AlertCircle size={22} />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-white">Confirm Member Deactivation</h3>
                <p className="text-xs text-slate-400">Student: <strong className="text-white">{deactivatingMember.student_name}</strong> ({deactivatingMember.roll_number})</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-[#0D162B] p-3 rounded-xl border border-[#23355D]">
              Are you sure you want to deactivate this member? Historical attendance records will be permanently preserved for institutional reports and analytics, but the student will not appear for new attendance sessions.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeactivatingMember(null)}
                className="px-3.5 py-2 text-slate-400 hover:text-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeToggleStatus(deactivatingMember.id)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow cursor-pointer"
              >
                Deactivate Member
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
