import React from 'react';

export const OfficialODPrintForm = ({
  club,
  selectedEvent,
  presentStudents = [],
  id = undefined,
  className = ''
}) => {
  if (!selectedEvent) return null;

  const dayOfWeek = selectedEvent.day_of_week || 
    (selectedEvent.event_date ? new Date(selectedEvent.event_date).toLocaleDateString('en-US', { weekday: 'long' }) : 'Monday');

  return (
    <div id={id} className={`bg-white text-[#0B192E] p-6 sm:p-8 rounded-2xl shadow-2xl border border-slate-300 space-y-6 ${className}`}>
      {/* Official Header */}
      <div className="text-center space-y-1 pb-4 border-b-2 border-[#0B192E]">
        <div className="flex justify-center mb-2">
          <img 
            src="/bhc_official_logo.png" 
            alt="BHC Crest Logo" 
            className="h-16 w-auto object-contain" 
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        </div>
        <h2 className="text-xs font-bold text-[#0B192E] tracking-wider uppercase">DEANERY OF EXTENSION ACTIVITIES</h2>
        <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#0B192E] tracking-wide">BISHOP HEBER COLLEGE (AUTONOMOUS)</h1>
        <p className="text-[10px] font-semibold text-slate-600">
          Nationally Reaccredited at the A++ Grade by NAAC with the CGPA of 3.69 out of 4<br/>
          Tiruchirappalli – 620 017, Tamil Nadu, India
        </p>
        <div className="pt-2">
          <span className="inline-block bg-[#0B192E] text-amber-300 text-xs font-bold px-4 py-1 rounded uppercase tracking-widest print:bg-slate-900 print:text-white">
            ATTENDANCE RECOMMENDATION / OD REQUEST
          </span>
          <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase tracking-wider">(AIDED / SELF-FINANCED)</p>
        </div>
      </div>

      {/* Metadata Table Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-300 font-medium">
        <div>
          <span className="font-bold text-[#0B192E]">Name of the Club:</span>
          <p className="text-slate-800 font-semibold mt-0.5">{club?.name || `Club ${selectedEvent.club_id}`}</p>
        </div>
        <div>
          <span className="font-bold text-[#0B192E]">Programme / Event Title:</span>
          <p className="text-slate-800 font-semibold mt-0.5">{selectedEvent.title}</p>
        </div>
        <div>
          <span className="font-bold text-[#0B192E]">Date & Day of Event:</span>
          <p className="text-slate-800 font-semibold mt-0.5">{selectedEvent.event_date} ({dayOfWeek})</p>
        </div>
        <div>
          <span className="font-bold text-[#0B192E]">Venue:</span>
          <p className="text-slate-800 mt-0.5">{selectedEvent.venue}</p>
        </div>
        <div>
          <span className="font-bold text-[#0B192E]">Timing:</span>
          <p className="text-slate-800 mt-0.5">{selectedEvent.event_time || '10:00 AM - 01:00 PM'}</p>
        </div>
        <div>
          <span className="font-bold text-[#0B192E]">No. of Days:</span>
          <p className="text-slate-800 mt-0.5">{selectedEvent.number_of_days || 1} Day/s</p>
        </div>
      </div>

      {/* Student Table — STRICTLY PRESENT STUDENTS ONLY */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse border border-slate-300">
          <thead>
            <tr className="bg-[#0B192E] text-white print:bg-slate-900 print:text-white">
              <th className="p-2.5 border border-slate-400 text-center w-12 font-bold">S.No</th>
              <th className="p-2.5 border border-slate-400 font-bold">Roll No</th>
              <th className="p-2.5 border border-slate-400 font-bold">Name of Student</th>
              <th className="p-2.5 border border-slate-400 font-bold">Department</th>
              <th className="p-2.5 border border-slate-400 text-center font-bold">Shift</th>
              <th className="p-2.5 border border-slate-400 text-center font-bold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {presentStudents.map((r, idx) => (
              <tr key={r.student_id || idx} className="hover:bg-slate-50 odd:bg-white even:bg-slate-50">
                <td className="p-2 border border-slate-300 text-center font-bold text-slate-500">{idx + 1}</td>
                <td className="p-2 border border-slate-300 font-mono font-bold text-[#0B192E]">{r.roll_number}</td>
                <td className="p-2 border border-slate-300 font-semibold text-slate-900">{r.student_name}</td>
                <td className="p-2 border border-slate-300 text-slate-700">{r.department}</td>
                <td className="p-2 border border-slate-300 text-center font-medium text-slate-600">{r.shift || 'Shift I'}</td>
                <td className="p-2 border border-slate-300 text-center">
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-400 font-bold px-2 py-0.5 rounded text-[10px] print:border-slate-400">
                    PRESENT
                  </span>
                </td>
              </tr>
            ))}
            {presentStudents.length === 0 && (
              <tr>
                <td colSpan="6" className="p-6 text-center text-slate-500 italic">
                  No students marked Present for this program. Mark attendance Present on the Attendance page first.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Summary Footer */}
      <div className="flex justify-between items-center text-xs font-bold bg-slate-100 p-3 rounded-xl border border-slate-300">
        <div className="text-[#0B192E]">Total Recommended Students (Present Only): {presentStudents.length}</div>
        <div className="text-slate-500 font-normal">Absent & unmarked students excluded as per BHC Deanery guidelines</div>
      </div>

      {/* 4 SIGNATURE APPROVAL BLOCKS FOR OFFICIAL OD RECOMMENDATION */}
      <div className="pt-6 border-t-2 border-[#0B192E]">
        <div className="grid grid-cols-4 gap-3 text-center">
          <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
            <div>
              <p className="font-bold text-xs text-[#0B192E]">COORDINATOR I</p>
              <p className="text-[9px] text-slate-500 font-medium">(Staff In-Charge)</p>
            </div>
            <div className="text-[10px] text-slate-400 font-mono">Signature: ________</div>
            <div className="text-[9px] text-slate-500">Date: ________</div>
          </div>

          <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
            <div>
              <p className="font-bold text-xs text-[#0B192E]">COORDINATOR II</p>
              <p className="text-[9px] text-slate-500 font-medium">(Overall Coordinator)</p>
            </div>
            <div className="text-[10px] text-slate-400 font-mono">Signature: ________</div>
            <div className="text-[9px] text-slate-500">Date: ________</div>
          </div>

          <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
            <div>
              <p className="font-bold text-xs text-[#0B192E]">DEAN</p>
              <p className="text-[9px] text-slate-500 font-medium">(Extension Activities)</p>
            </div>
            <div className="text-[10px] text-slate-400 font-mono">Signature: ________</div>
            <div className="text-[9px] text-slate-500">Date: ________</div>
          </div>

          <div className="p-3 border border-slate-300 rounded-xl bg-slate-50 space-y-6">
            <div>
              <p className="font-bold text-xs text-[#0B192E]">VICE PRINCIPAL</p>
              <p className="text-[9px] text-slate-500 font-medium">(Bishop Heber College)</p>
            </div>
            <div className="text-[10px] text-slate-400 font-mono">Signature: ________</div>
            <div className="text-[9px] text-slate-500">Date: ________</div>
          </div>
        </div>
      </div>
    </div>
  );
};
