import React, { useState } from 'react';
import { api } from '../services/api';
import { Printer, Download, ArrowLeft, CheckCircle, Save, FileText, Send, AlertCircle } from 'lucide-react';

export const AttendanceSheet = ({
  event,
  club,
  attendanceRecords = [],
  sessionState = 'DRAFT',
  onBack,
  onStatusChange,
  isEditable = true,
  onSave,
  onSubmitSession,
  onRequestCorrection
}) => {
  const [docMode, setDocMode] = useState('attendance_sheet'); // 'attendance_sheet' or 'official_od'
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [requestedStatus, setRequestedStatus] = useState('PRESENT');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');

  const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
  const absentCount = attendanceRecords.filter(r => r.status === 'ABSENT').length;
  const totalCount = attendanceRecords.length;
  const attendancePercentage = totalCount > 0 ? ((presentCount / totalCount) * 100).toFixed(1) : '0.0';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadAttendancePDF = async () => {
    if (event?.id) {
      await api.downloadAttendanceSheetPDF(event.id);
    }
  };

  const handleDownloadODPDF = async () => {
    if (event?.id) {
      await api.downloadOfficialODPDF(event.id);
    }
  };

  const handleDownloadExcel = async () => {
    if (event?.id) {
      await api.downloadEventExcel(event.id);
    }
  };

  const handleCorrectionSubmit = (e) => {
    e.preventDefault();
    if (onRequestCorrection && selectedRecord) {
      onRequestCorrection(selectedRecord.id, requestedStatus, reason);
      setMsg('Correction request submitted for Coordinator review.');
      setShowCorrectionModal(false);
      setReason('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Toolbar & Document Mode Switcher */}
      <div className="no-print bg-[#111C35] p-4 rounded-2xl shadow-xl border border-[#23355D] flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="bg-[#162345] hover:bg-[#1E293B] text-slate-300 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-[#23355D] cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Events
          </button>
          
          {/* Document Format Switcher (REQUIREMENT 14 & 15) */}
          <div className="flex bg-[#0D162B] p-1 rounded-xl border border-[#23355D] text-xs font-bold">
            <button
              onClick={() => setDocMode('attendance_sheet')}
              className={`px-3 py-1 rounded-lg cursor-pointer transition-all ${
                docMode === 'attendance_sheet' ? 'bg-[#7C3AED] text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Attendance Sheet (2 Signatures)
            </button>
            <button
              onClick={() => setDocMode('official_od')}
              className={`px-3 py-1 rounded-lg cursor-pointer transition-all ${
                docMode === 'official_od' ? 'bg-[#7C3AED] text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Official BHC OD Form (4 Signatures)
            </button>
          </div>
        </div>

        {/* Action Buttons (REQUIREMENT 16) */}
        <div className="flex flex-wrap items-center gap-2">
          {isEditable && sessionState === 'DRAFT' && (
            <>
              <button
                onClick={onSave}
                className="bg-[#7C3AED] hover:bg-purple-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow flex items-center gap-1 cursor-pointer"
              >
                <Save size={13} /> Save Draft
              </button>

              <button
                onClick={onSubmitSession}
                className="bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle size={13} /> Submit & Lock
              </button>
            </>
          )}

          {docMode === 'attendance_sheet' ? (
            <>
              <button onClick={handleDownloadAttendancePDF} className="bg-[#1e3a8a] text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-[#d4af37]/40 flex items-center gap-1 cursor-pointer">
                <Download size={13} /> Download Attendance PDF
              </button>
              <button onClick={handlePrint} className="bg-[#162345] text-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl border border-[#23355D] flex items-center gap-1 cursor-pointer">
                <Printer size={13} /> Print Attendance
              </button>
            </>
          ) : (
            <>
              <button onClick={handleDownloadODPDF} className="bg-[#7C3AED] text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-purple-400 flex items-center gap-1 cursor-pointer">
                <Download size={13} /> Download OD PDF
              </button>
              <button onClick={handlePrint} className="bg-[#162345] text-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl border border-[#23355D] flex items-center gap-1 cursor-pointer">
                <Printer size={13} /> Print OD Form
              </button>
            </>
          )}

          <button onClick={handleDownloadExcel} className="bg-emerald-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer">
            <Download size={13} /> Download Excel
          </button>
        </div>
      </div>

      {msg && (
        <div className="no-print p-3 bg-emerald-950/60 border border-emerald-700 text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle size={16} /> {msg}
        </div>
      )}

      {/* Printable Sheet View */}
      <div id="printable-bhc-form" className="bg-white text-slate-900 p-8 rounded-2xl shadow-2xl border border-slate-300 space-y-6">
        {docMode === 'official_od' ? (
          /* OFFICIAL BHC OD REQUEST (REQUIREMENT 15: 4 SIGNATURE BLOCKS) */
          <div className="text-center space-y-1 pb-4 border-b-2 border-[#0B192E]">
            <div className="flex justify-center mb-2">
              <img src="/bhc_official_logo.png" alt="BHC Crest Logo" className="h-16 w-auto object-contain" />
            </div>
            <h2 className="text-xs font-bold text-[#0B192E] tracking-wider uppercase">DEANERY OF EXTENSION ACTIVITIES</h2>
            <h1 className="text-xl font-serif font-bold text-[#0B192E] tracking-wide">BISHOP HEBER COLLEGE (AUTONOMOUS)</h1>
            <p className="text-[10px] font-semibold text-slate-600">
              Nationally Reaccredited at the A++ Grade by NAAC with the CGPA of 3.69 out of 4<br/>
              Tiruchirappalli – 620 017, Tamil Nadu, India
            </p>
            <div className="pt-2">
              <span className="inline-block bg-[#0B192E] text-amber-300 text-xs font-bold px-4 py-1 rounded uppercase tracking-widest">
                ATTENDANCE RECOMMENDATION / OD REQUEST
              </span>
            </div>
          </div>
        ) : (
          /* DEDICATED CLUB ATTENDANCE SHEET (REQUIREMENT 14: 2 SIGNATURE BLOCKS) */
          <div className="text-center space-y-1 pb-4 border-b-2 border-[#0B192E]">
            <div className="flex justify-center mb-2">
              <img src="/bhc_official_logo.png" alt="BHC Crest Logo" className="h-14 w-auto object-contain" />
            </div>
            <h1 className="text-xl font-serif font-bold text-[#0B192E] tracking-wide">BISHOP HEBER COLLEGE (AUTONOMOUS)</h1>
            <h2 className="text-xs font-bold text-[#7C3AED] uppercase tracking-wider mt-1">
              CLUB ATTENDANCE SESSION SHEET — {club?.name?.toUpperCase()}
            </h2>
          </div>
        )}

        {/* Metadata Table */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-300 font-medium">
          <div>
            <span className="font-bold text-[#0B192E]">Name of the Club:</span>
            <p className="text-slate-800 font-semibold mt-0.5">{club?.name} ({club?.club_code})</p>
          </div>
          <div>
            <span className="font-bold text-[#0B192E]">Programme / Event Title:</span>
            <p className="text-slate-800 font-semibold mt-0.5">{event?.title}</p>
          </div>
          <div>
            <span className="font-bold text-[#0B192E]">Date & Day of Event:</span>
            <p className="text-slate-800 font-semibold mt-0.5">{event?.event_date} ({event?.day_of_week})</p>
          </div>
          <div>
            <span className="font-bold text-[#0B192E]">Venue:</span>
            <p className="text-slate-800 mt-0.5">{event?.venue}</p>
          </div>
          <div>
            <span className="font-bold text-[#0B192E]">Timing:</span>
            <p className="text-slate-800 mt-0.5">{event?.event_time}</p>
          </div>
          <div>
            <span className="font-bold text-[#0B192E]">Duration:</span>
            <p className="text-slate-800 mt-0.5">{event?.number_of_days || 1} Day/s</p>
          </div>
        </div>

        {/* Student Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse border border-slate-300">
            <thead>
              <tr className="bg-[#0B192E] text-white">
                <th className="p-2 border border-slate-400 text-center w-12">S.No</th>
                <th className="p-2 border border-slate-400">Roll Number</th>
                <th className="p-2 border border-slate-400">Name of the Student</th>
                <th className="p-2 border border-slate-400">Department</th>
                <th className="p-2 border border-slate-400 text-center">Shift</th>
                <th className="p-2 border border-slate-400 text-center">Attendance Status</th>
                <th className="p-2 border border-slate-400 text-center w-28">Signature</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {attendanceRecords.map((r, idx) => (
                <tr key={r.id || idx} className="hover:bg-slate-50 odd:bg-white even:bg-slate-50">
                  <td className="p-2 border border-slate-300 text-center font-bold text-slate-500">{idx + 1}</td>
                  <td className="p-2 border border-slate-300 font-mono font-bold text-[#0B192E]">{r.roll_number}</td>
                  <td className="p-2 border border-slate-300 font-semibold text-slate-900">{r.student_name}</td>
                  <td className="p-2 border border-slate-300 text-slate-700">{r.department}</td>
                  <td className="p-2 border border-slate-300 text-center font-medium text-slate-600">{r.shift || 'Shift I'}</td>
                  
                  <td className="p-2 border border-slate-300 text-center">
                    {isEditable && sessionState === 'DRAFT' ? (
                      <div className="flex justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onStatusChange(r.student_id, 'PRESENT')}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                            r.status === 'PRESENT' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          onClick={() => onStatusChange(r.student_id, 'ABSENT')}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                            r.status === 'ABSENT' ? 'bg-rose-600 text-white shadow' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          Absent
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-2">
                        <span className={`font-bold px-2.5 py-0.5 rounded text-[11px] ${
                          r.status === 'PRESENT' ? 'bg-emerald-100 text-emerald-800 border border-emerald-400' : 'bg-rose-100 text-rose-800 border border-rose-400'
                        }`}>
                          {r.status}
                        </span>
                        
                        {sessionState !== 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => { setSelectedRecord(r); setRequestedStatus(r.status === 'PRESENT' ? 'ABSENT' : 'PRESENT'); setShowCorrectionModal(true); }}
                            className="no-print text-[10px] text-purple-700 underline font-semibold hover:text-purple-900"
                          >
                            Correct
                          </button>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="p-2 border border-slate-300 text-center text-slate-300 font-mono">
                    ______________
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary Footer */}
        <div className="flex justify-between items-center text-xs font-bold bg-slate-100 p-3 rounded-xl border border-slate-300">
          <div>Total Enrolled: {totalCount} Students</div>
          <div className="text-emerald-700">Present: {presentCount}</div>
          <div className="text-rose-700">Absent: {absentCount}</div>
          <div className="text-[#0B192E]">Attendance Percentage: {attendancePercentage}%</div>
        </div>

        {/* SIGNATURE SECTION SWITCHER */}
        <div className="pt-6 border-t-2 border-[#0B192E]">
          {docMode === 'attendance_sheet' ? (
            /* 2 SIGNATURE BLOCKS FOR ATTENDANCE SHEET (REQUIREMENT 14) */
            <div className="grid grid-cols-2 gap-8 text-center">
              <div className="p-4 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
                <div>
                  <p className="font-bold text-xs text-[#0B192E]">STAFF IN-CHARGE</p>
                  <p className="text-[10px] text-slate-500 font-medium">(Club Admin Signature)</p>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Signature: ________________</div>
                <div className="text-[10px] text-slate-500">Date: ________________</div>
              </div>

              <div className="p-4 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
                <div>
                  <p className="font-bold text-xs text-[#0B192E]">CLUB COORDINATOR</p>
                  <p className="text-[10px] text-slate-500 font-medium">(Deanery Verification)</p>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Signature: ________________</div>
                <div className="text-[10px] text-slate-500">Date: ________________</div>
              </div>
            </div>
          ) : (
            /* 4 SIGNATURE BLOCKS FOR OFFICIAL OD REQUEST (REQUIREMENT 15) */
            <div className="grid grid-cols-4 gap-4 text-center">
              <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
                <div>
                  <p className="font-bold text-xs text-[#0B192E]">COORDINATOR I</p>
                  <p className="text-[10px] text-slate-500 font-medium">(Staff In-Charge)</p>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Signature: ________</div>
                <div className="text-[10px] text-slate-500">Date: ________</div>
              </div>

              <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
                <div>
                  <p className="font-bold text-xs text-[#0B192E]">COORDINATOR II</p>
                  <p className="text-[10px] text-slate-500 font-medium">(Overall Club Coordinator)</p>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Signature: ________</div>
                <div className="text-[10px] text-slate-500">Date: ________</div>
              </div>

              <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
                <div>
                  <p className="font-bold text-xs text-[#0B192E]">DEAN</p>
                  <p className="text-[10px] text-slate-500 font-medium">(Extension Activities)</p>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Signature: ________</div>
                <div className="text-[10px] text-slate-500">Date: ________</div>
              </div>

              <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
                <div>
                  <p className="font-bold text-xs text-[#0B192E]">VICE PRINCIPAL</p>
                  <p className="text-[10px] text-slate-500 font-medium">(Bishop Heber College)</p>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Signature: ________</div>
                <div className="text-[10px] text-slate-500">Date: ________</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Attendance Correction Modal */}
      {showCorrectionModal && selectedRecord && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111C35] max-w-md w-full rounded-2xl p-6 shadow-2xl border-2 border-[#7C3AED]">
            <h3 className="font-serif font-bold text-base text-white mb-3 border-b border-[#23355D] pb-2 flex items-center gap-2">
              <AlertCircle size={18} className="text-amber-400" /> Attendance Correction Request
            </h3>
            <form onSubmit={handleCorrectionSubmit} className="space-y-4 text-xs">
              <div>
                <p className="text-slate-300">Student Name: <strong className="text-white">{selectedRecord.student_name}</strong></p>
                <p className="text-slate-300">Roll Number: <strong className="font-mono text-amber-300">{selectedRecord.roll_number}</strong></p>
                <p className="text-slate-300">Current Status: <strong className="text-rose-400">{selectedRecord.status}</strong></p>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Requested Correction Status</label>
                <select
                  value={requestedStatus}
                  onChange={(e) => setRequestedStatus(e.target.value)}
                  className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white font-bold"
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Reason for Correction (Required)</label>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for correction request..."
                  className="w-full p-2.5 bg-[#0D162B] border border-[#23355D] rounded-xl text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCorrectionModal(false)} className="px-3 py-1.5 text-slate-400">Cancel</button>
                <button type="submit" className="px-4 py-1.5 bg-[#7C3AED] text-white font-bold rounded-xl shadow">Submit for Review</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
