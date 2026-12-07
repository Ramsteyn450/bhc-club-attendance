import React from 'react';

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
};

const getDayName = (selectedEvent) => {
  if (selectedEvent?.day_of_week) return selectedEvent.day_of_week;
  if (!selectedEvent?.event_date) return '';
  const parts = String(selectedEvent.event_date).split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return dt.toLocaleDateString('en-US', { weekday: 'long' });
  }
  return new Date(selectedEvent.event_date).toLocaleDateString('en-US', { weekday: 'long' });
};

export const OfficialODPrintForm = ({
  club,
  selectedEvent,
  presentStudents = [],
  id = undefined,
  className = ''
}) => {
  if (!selectedEvent) return null;

  const dayOfWeek = getDayName(selectedEvent);
  const formattedDate = formatDisplayDate(selectedEvent.event_date);
  const clubName = club?.name || (selectedEvent.club_id ? `Club ${selectedEvent.club_id}` : '');
  const numDays = selectedEvent.number_of_days || 1;
  const programmeTitle = selectedEvent.title || '';

  const totalRows = Math.max(10, presentStudents.length);
  const rows = Array.from({ length: totalRows }, (_, idx) => presentStudents[idx] || null);

  return (
    <div
      id={id}
      className={`bg-white text-black p-6 sm:p-10 rounded-2xl shadow-2xl border border-slate-300 space-y-5 font-serif print:rounded-none print:shadow-none print:border-none print:p-2 ${className}`}
    >
      {/* Institutional Crest & Title */}
      <div className="text-center space-y-1">
        <div className="flex justify-center mb-1.5">
          <img
            src="/bhc_official_logo.png"
            alt="BHC Crest Logo"
            className="h-14 w-auto object-contain"
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        </div>
        <p className="text-[11px] font-bold tracking-wider uppercase text-slate-700">
          BISHOP HEBER COLLEGE (AUTONOMOUS), TIRUCHIRAPPALLI - 620 017
        </p>
        <h1 className="text-base sm:text-lg font-bold uppercase tracking-wide text-black pt-1 underline underline-offset-4">
          ATTENDANCE RECOMMENDATION / OD REQUEST
        </h1>
        <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-black">
          (AIDED / SELF-FINANCED)
        </p>
      </div>

      {/* Lined Form Header Fields */}
      <div className="space-y-2.5 text-xs sm:text-sm text-black pt-2">
        <div className="flex items-end gap-2">
          <span className="font-bold whitespace-nowrap w-36">Name of the Club</span>
          <span className="font-bold">:</span>
          <span className="flex-1 border-b border-black pb-0.5 px-1 font-semibold min-h-[1.25rem]">
            {clubName}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-7 flex items-end gap-2">
            <span className="font-bold whitespace-nowrap w-36">Date</span>
            <span className="font-bold">:</span>
            <span className="flex-1 border-b border-black pb-0.5 px-1 font-semibold min-h-[1.25rem]">
              {formattedDate}
            </span>
          </div>
          <div className="sm:col-span-5 flex items-end gap-2">
            <span className="font-bold whitespace-nowrap">Day :</span>
            <span className="flex-1 border-b border-black pb-0.5 px-1 font-semibold min-h-[1.25rem]">
              {dayOfWeek}
            </span>
          </div>
        </div>

        <div className="flex items-end gap-2">
          <span className="font-bold whitespace-nowrap w-36">No. of. Days</span>
          <span className="font-bold">:</span>
          <span className="w-48 sm:w-64 border-b border-black pb-0.5 px-1 font-semibold min-h-[1.25rem]">
            {numDays}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-end gap-2">
            <span className="font-bold whitespace-nowrap w-36">Programme</span>
            <span className="font-bold">:</span>
            <span className="flex-1 border-b border-black pb-0.5 px-1 font-semibold min-h-[1.25rem]">
              {programmeTitle}
            </span>
          </div>
          <div className="w-full border-b border-black h-4" />
        </div>
      </div>

      {/* Attendance Recommendation Table */}
      <div className="overflow-x-auto pt-1">
        <table className="w-full text-xs sm:text-sm text-left border-collapse border border-black bg-white">
          <thead>
            <tr className="bg-white text-black">
              <th className="py-2 px-2.5 border border-black text-center font-bold w-14">S. No</th>
              <th className="py-2 px-2.5 border border-black text-center font-bold w-32">Roll No</th>
              <th className="py-2 px-2.5 border border-black text-center font-bold">Name of the Student</th>
              <th className="py-2 px-2.5 border border-black text-center font-bold">Department</th>
              <th className="py-2 px-2.5 border border-black text-center font-bold w-24">Shift</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={r?.student_id || `blank-${idx}`} className="bg-white">
                <td className="py-1.5 px-2.5 border border-black text-center font-bold h-8">
                  {idx + 1}
                </td>
                <td className="py-1.5 px-2.5 border border-black text-center font-semibold">
                  {r?.roll_number || ''}
                </td>
                <td className="py-1.5 px-2.5 border border-black font-medium">
                  {r?.student_name || ''}
                </td>
                <td className="py-1.5 px-2.5 border border-black">
                  {r?.department || ''}
                </td>
                <td className="py-1.5 px-2.5 border border-black text-center">
                  {r ? (r.shift || 'Shift I') : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {presentStudents.length === 0 && (
        <p className="no-print text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 font-sans">
          Note: No students are marked Present for this program yet. Mark attendance on the Attendance tab to populate the student rows.
        </p>
      )}

      {/* Signature Row: Coordinator I & Coordinator II */}
      <div className="pt-14 pb-2 flex justify-between items-end px-4 sm:px-8 text-xs sm:text-sm font-bold text-black">
        <div className="text-center">
          <div className="border-t border-black pt-1 px-6">Coordinator I</div>
        </div>
        <div className="text-center">
          <div className="border-t border-black pt-1 px-6">Coordinator II</div>
        </div>
      </div>
    </div>
  );
};
