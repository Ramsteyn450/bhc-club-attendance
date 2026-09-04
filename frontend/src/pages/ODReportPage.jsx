import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import { Download, Printer, Send, CheckCircle, FileText, AlertCircle, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { OfficialODPrintForm } from '../components/OfficialODPrintForm';
import { useToast } from '../context/ToastContext';

export const ODReportPage = ({
  events = [],
  club,
  attendanceRecords = [],
  selectedEvent,
  onSelectEvent,
  onSendToCoordinator
}) => {
  const { showToast } = useToast();
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [sendingCoord, setSendingCoord] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  // REQUIREMENT: STRICTLY PRESENT STUDENTS ONLY
  const presentStudentsOnly = attendanceRecords.filter(r => r.status === 'PRESENT');

  const handleDownloadODPDF = async () => {
    if (!selectedEvent) {
      showToast('Please select a program first.', 'warning', 3000);
      return;
    }
    if (attendanceRecords.length === 0) {
      showToast('Attendance must be submitted before generating the OD report.', 'warning', 3000);
      return;
    }
    if (presentStudentsOnly.length === 0) {
      showToast('No present students found. OD report cannot be generated.', 'warning', 3000);
      return;
    }

    setPdfDownloading(true);

    try {
      const safeClub = (club?.name || 'Club').replace(/[^a-zA-Z0-9_-]/g, '_');
      const safeProg = (selectedEvent.title || 'Program').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fallbackName = `BHC_OD_Report_${safeClub}_${safeProg}_${selectedEvent.event_date}.pdf`;

      await api.downloadOfficialODPDF(selectedEvent.id, fallbackName);
      showToast('OD PDF downloaded successfully.', 'success', 3000);
    } catch (err) {
      showToast(err.message || 'Failed to download OD PDF.', 'error', 3000);
    } finally {
      setPdfDownloading(false);
    }
  };

  const handlePrint = async () => {
    if (!selectedEvent) {
      showToast('Please select a program first.', 'warning', 3000);
      return;
    }
    if (attendanceRecords.length === 0) {
      showToast('Attendance must be submitted before printing the OD form.', 'warning', 3000);
      return;
    }
    if (presentStudentsOnly.length === 0) {
      showToast('No present students found. OD form cannot be printed.', 'warning', 3000);
      return;
    }

    setIsPrinting(true);

    // Wait for all images inside document to load
    const images = Array.from(document.querySelectorAll('#od-print-document img, #printable-bhc-od-form img'));
    await Promise.all(
      images.map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise(resolve => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      })
    );

    // Wait for full DOM paint before triggering print
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
        setIsPrinting(false);
      });
    });
  };

  const handleSend = async () => {
    if (!selectedEvent) {
      showToast('Please select a program first.', 'warning', 3000);
      return;
    }
    if (presentStudentsOnly.length === 0) {
      showToast('No present students found. OD report cannot be dispatched.', 'warning', 3000);
      return;
    }

    setSendingCoord(true);

    try {
      const res = await api.sendToCoordinator(selectedEvent.id);
      if (res.message) {
        showToast(res.message, 'success', 3000);
      } else {
        showToast('OD report submitted to Coordinator successfully.', 'success', 3000);
      }
    } catch (err) {
      showToast(err.message || 'Failed to submit OD report to Coordinator.', 'error', 3000);
    } finally {
      setSendingCoord(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 
        PRINT STYLING ARCHITECTURE:
        Hides #root entirely during @media print and displays the portal #od-print-document directly.
        This guarantees 0 parent flex/overflow clipping and 100% white A4 print output.
      */}
      <style>{`
        @media screen {
          #od-print-document {
            display: none !important;
          }
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm 15mm;
          }

          /* Hide application root completely */
          #root {
            display: none !important;
          }

          /* Reset body */
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            color: #0B192E !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            font-size: 11pt !important;
          }

          /* Display ONLY the portal print document */
          #od-print-document {
            display: block !important;
            visibility: visible !important;
            position: static !important;
            width: 100% !important;
            background: white !important;
            color: #0B192E !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }

          #od-print-document * {
            visibility: visible !important;
            color: #0B192E !important;
          }

          #od-print-document table {
            width: 100% !important;
            border-collapse: collapse !important;
          }

          #od-print-document th, #od-print-document td {
            border: 1px solid #1E293B !important;
            padding: 6px 8px !important;
            color: #0B192E !important;
          }

          #od-print-document th {
            background-color: #F1F5F9 !important;
            font-weight: bold !important;
            color: #0B192E !important;
          }

          #od-print-document tr {
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* 1. Header Action Bar & Program Selector */}
      <div className="no-print bg-[#111C35] p-5 rounded-2xl shadow-xl border border-[#23355D] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-amber-300 bg-[#7C3AED] px-2.5 py-0.5 rounded uppercase border border-purple-400">
              OFFICIAL DEANERY REPORTING
            </span>
            <span className="text-[10px] text-emerald-400 font-mono font-bold">PRESENT STUDENTS ONLY</span>
          </div>
          <h1 className="text-xl font-serif font-bold text-white mt-1 flex items-center gap-2">
            <FileText size={22} className="text-[#8B5CF6]" /> Official BHC OD Request Recommendation Page
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Reads submitted session attendance data and generates official OD recommendation documents.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadODPDF}
            disabled={!selectedEvent || pdfDownloading}
            className="bg-[#7C3AED] hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow border border-purple-400 flex items-center gap-1.5 cursor-pointer"
          >
            {pdfDownloading ? (
              <><Loader2 size={14} className="animate-spin" /> Generating PDF...</>
            ) : (
              <><Download size={14} /> Download OD PDF</>
            )}
          </button>

          <button
            onClick={handlePrint}
            disabled={!selectedEvent || isPrinting}
            className="bg-[#162345] hover:bg-[#1E293B] disabled:opacity-50 text-slate-200 text-xs font-bold px-3.5 py-2 rounded-xl border border-[#23355D] flex items-center gap-1.5 cursor-pointer"
          >
            {isPrinting ? (
              <><Loader2 size={14} className="animate-spin" /> Preparing print...</>
            ) : (
              <><Printer size={14} /> Print OD Form</>
            )}
          </button>

          <button
            onClick={handleSend}
            disabled={!selectedEvent || sendingCoord}
            className="bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow cursor-pointer"
          >
            {sendingCoord ? (
              <><Loader2 size={14} className="animate-spin" /> Submitting...</>
            ) : (
              <><Send size={14} /> Send to Coordinator</>
            )}
          </button>
        </div>
      </div>

      {/* Program Selector Bar */}
      <div className="no-print bg-[#111C35] p-4 rounded-xl border border-[#23355D] flex flex-wrap justify-between items-center gap-3 text-xs">
        <div className="w-full md:w-96">
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">Select Program for OD Generation</label>
          <select
            value={selectedEvent?.id || ''}
            onChange={(e) => {
              const ev = events.find(item => item.id === parseInt(e.target.value));
              if (ev && onSelectEvent) onSelectEvent(ev);
            }}
            className="w-full p-2 bg-[#162345] border border-[#23355D] rounded-xl text-white font-bold text-xs"
          >
            {events.length === 0 ? (
              <option value="">No programs allocated for this club</option>
            ) : (
              events.map(ev => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.event_date})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-3 text-slate-300 font-bold bg-[#0D162B] px-4 py-2 rounded-xl border border-[#23355D]">
          <span>Recommended Present Students: <strong className="text-emerald-400 text-sm">{presentStudentsOnly.length}</strong> / {attendanceRecords.length}</span>
        </div>
      </div>

      {/* Empty State Guard if no program is selected */}
      {!selectedEvent ? (
        <div className="no-print bg-[#111C35] p-12 rounded-2xl border border-[#23355D] text-center space-y-3">
          <AlertCircle size={40} className="text-amber-400 mx-auto" />
          <h3 className="text-white font-bold text-base">Select a program to generate the OD report.</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Choose an allocated program from the dropdown above to load the official Deanery OD recommendation document.
          </p>
        </div>
      ) : (
        /* In-Dashboard Screen Preview */
        <div id="printable-bhc-od-form">
          <OfficialODPrintForm
            club={club}
            selectedEvent={selectedEvent}
            presentStudents={presentStudentsOnly}
          />
        </div>
      )}

      {/* Dedicated Portal for Print Media Attached Directly to document.body */}
      {selectedEvent && typeof document !== 'undefined' && ReactDOM.createPortal(
        <OfficialODPrintForm
          id="od-print-document"
          club={club}
          selectedEvent={selectedEvent}
          presentStudents={presentStudentsOnly}
        />,
        document.body
      )}
    </div>
  );
};
