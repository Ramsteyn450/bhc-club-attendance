import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { 
  FileSpreadsheet, Upload, Download, CheckCircle2, AlertTriangle, XCircle, ArrowRight, RefreshCw, Info, Check, X
} from 'lucide-react';

export const ExcelImporter = ({ clubId, onImportSuccess }) => {
  const { showToast } = useToast();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [previewData, setPreviewData] = useState([]);
  const [stats, setStats] = useState({ total: 0, valid: 0, duplicate: 0, invalid: 0 });
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState('success'); // 'success' | 'error' | 'warning'
  const fileInputRef = useRef(null);

  const handleDownloadTemplate = () => {
    // Generate clean CSV template matching the standard format
    const csvContent = "data:text/csv;charset=utf-8," 
      + "Roll Number,Student Name,Department,Shift,Year,Email,Phone\n"
      + "231101001,Karthik Raja M,Computer Science,Shift I,II Year,231101001@bhc.edu.in,9842400001\n"
      + "231101002,Priya Dharshini K,Mathematics,Shift II,III Year,231101002@bhc.edu.in,9842400002\n"
      + "231101003,Suresh Subramanian,Physics,Shift I,I Year,231101003@bhc.edu.in,9842400003\n";
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "BHC_Club_Member_Import_Template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = async (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setMsg('');
    setValidating(true);

    try {
      // 1. Try server-side validation first for 100% DB-backed duplicate verification
      const res = await api.validateMembersExcel(selectedFile, clubId);
      if (res && res.preview && Array.isArray(res.preview)) {
        setPreviewData(res.preview);
        setStats({
          total: res.total_rows || res.preview.length,
          valid: res.valid_count || 0,
          duplicate: res.duplicate_count || 0,
          invalid: res.invalid_count || 0
        });
        setValidating(false);
        return;
      }
    } catch (serverErr) {
      console.warn("Server validation fallback to client parsing:", serverErr);
    }

    // 2. Client-side XLSX fallback parsing
    try {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const firstSheetName = wb.SheetNames[0];
          const ws = wb.Sheets[firstSheetName];
          const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

          if (!rawData || rawData.length <= 1) {
            setPreviewData([]);
            setStats({ total: 0, valid: 0, duplicate: 0, invalid: 0 });
            setMsg('Uploaded file is empty or missing data rows.');
            setMsgType('error');
            setValidating(false);
            return;
          }

          const headerRow = rawData[0];
          const headerMap = {};
          headerRow.forEach((h, idx) => {
            const cleanH = String(h).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (['rollnumber', 'rollno', 'roll', 'regno', 'registernumber', 'registerno'].includes(cleanH)) headerMap['roll_number'] = idx;
            else if (['studentname', 'name', 'fullname', 'student'].includes(cleanH)) headerMap['student_name'] = idx;
            else if (['department', 'dept', 'major', 'branch'].includes(cleanH)) headerMap['department'] = idx;
            else if (['shift', 'section'].includes(cleanH)) headerMap['shift'] = idx;
            else if (['year', 'classyear', 'studyyear'].includes(cleanH)) headerMap['year'] = idx;
            else if (['email', 'emailid', 'mail'].includes(cleanH)) headerMap['email'] = idx;
            else if (['phone', 'mobile', 'contact', 'phonenumber'].includes(cleanH)) headerMap['phone'] = idx;
          });

          if (headerMap['roll_number'] === undefined) headerMap['roll_number'] = 0;
          if (headerMap['student_name'] === undefined) headerMap['student_name'] = 1;
          if (headerMap['department'] === undefined) headerMap['department'] = 2;
          if (headerMap['shift'] === undefined) headerMap['shift'] = 3;
          if (headerMap['year'] === undefined) headerMap['year'] = 4;

          const seenInFile = new Set();
          const rows = [];

          for (let i = 1; i < rawData.length; i++) {
            const r = rawData[i];
            if (!r || !r.some(cell => String(cell).trim() !== '')) continue;

            const rawRoll = r[headerMap['roll_number']] !== undefined ? String(r[headerMap['roll_number']]).trim() : '';
            const rollNo = rawRoll.replace(/\.0$/, '').toUpperCase();
            const name = r[headerMap['student_name']] !== undefined ? String(r[headerMap['student_name']]).trim() : '';
            const dept = r[headerMap['department']] !== undefined ? String(r[headerMap['department']]).trim() : '';
            const shift = r[headerMap['shift']] !== undefined && String(r[headerMap['shift']]).trim() ? String(r[headerMap['shift']]).trim() : 'Shift I';
            const year = r[headerMap['year']] !== undefined && String(r[headerMap['year']]).trim() ? String(r[headerMap['year']]).trim() : 'II Year';

            let status = 'VALID';
            let reason = '-';

            if (!rollNo) {
              status = 'INVALID';
              reason = 'Missing Roll Number';
            } else if (!name) {
              status = 'INVALID';
              reason = 'Missing Student Name';
            } else if (!dept) {
              status = 'INVALID';
              reason = 'Missing Department';
            } else if (seenInFile.has(rollNo)) {
              status = 'DUPLICATE';
              reason = 'Duplicate Roll Number found in uploaded file.';
            } else {
              seenInFile.add(rollNo);
            }

            rows.push({
              row: i + 1,
              roll_number: rollNo,
              student_name: name,
              department: dept,
              shift,
              year,
              status,
              reason
            });
          }

          setPreviewData(rows);
          setStats({
            total: rows.length,
            valid: rows.filter(x => x.status === 'VALID').length,
            duplicate: rows.filter(x => x.status === 'DUPLICATE').length,
            invalid: rows.filter(x => x.status === 'INVALID').length
          });
        } catch (parseErr) {
          setMsg('Failed to parse Excel file. Please ensure valid .xlsx, .xls, or .csv format.');
          setMsgType('error');
        } finally {
          setValidating(false);
        }
      };
      reader.readAsBinaryString(selectedFile);
    } catch (e) {
      setValidating(false);
      setMsg('Error reading uploaded file.');
      setMsgType('error');
    }
  };

  const handleClearFile = () => {
    setFile(null);
    setPreviewData([]);
    setStats({ total: 0, valid: 0, duplicate: 0, invalid: 0 });
    setMsg('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = async () => {
    if (!file) return;
    setLoading(true);
    setMsg('');

    try {
      const res = await api.importMembersExcel(file, clubId);

      const added = res.added_count || 0;
      const skipped = res.skipped_count || 0;

      if (added > 0) {
        const successMessage = res.message || `${added} members imported successfully.`;
        setMsg(successMessage);
        setMsgType('success');
        showToast(successMessage, 'success', 3000);
      } else {
        const warnMessage = res.message || 'No new members imported. All uploaded Roll Numbers already exist in this club.';
        setMsg(warnMessage);
        setMsgType('warning');
        showToast(warnMessage, 'warning', 3000);
      }

      // Reset state and notify parent to refresh roster immediately
      setFile(null);
      setPreviewData([]);
      setStats({ total: 0, valid: 0, duplicate: 0, invalid: 0 });
      if (fileInputRef.current) fileInputRef.current.value = '';

      if (onImportSuccess) {
        setTimeout(() => {
          onImportSuccess();
        }, 300);
      }
    } catch (err) {
      const errMessage = err.message || 'Failed to complete batch member import.';
      setMsg(errMessage);
      setMsgType('error');
      showToast(errMessage, 'error', 3000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#111C35] rounded-2xl p-6 border border-[#23355D] shadow-xl space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#23355D] pb-4">
        <div>
          <h3 className="font-serif font-bold text-white text-base flex items-center gap-2">
            <FileSpreadsheet className="text-emerald-400" size={20} /> Batch Import Club Members from Excel
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Upload .xlsx, .xls or .csv file containing student enrollment records.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="bg-[#162345] hover:bg-[#1E293B] text-emerald-300 text-xs font-bold px-3.5 py-2 rounded-xl border border-emerald-800 flex items-center gap-1.5 cursor-pointer shadow transition-colors"
        >
          <Download size={14} /> Download Excel Template
        </button>
      </div>

      {msg && (
        <div className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 border ${
          msgType === 'success' ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300' :
          msgType === 'warning' ? 'bg-amber-950/70 border-amber-700 text-amber-300' :
          'bg-rose-950/70 border-rose-700 text-rose-300'
        }`}>
          {msgType === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
          {msgType === 'warning' && <AlertTriangle size={16} className="text-amber-400 shrink-0" />}
          {msgType === 'error' && <XCircle size={16} className="text-rose-400 shrink-0" />}
          <span>{msg}</span>
        </div>
      )}

      {/* Upload Drag & Drop Area */}
      <div className="border-2 border-dashed border-[#23355D] hover:border-[#7C3AED] rounded-2xl p-8 text-center bg-[#0D162B] transition-colors">
        <Upload className="mx-auto text-[#7C3AED] mb-3" size={36} />
        <p className="text-xs font-bold text-slate-200">
          Click to browse or drag and drop your Excel roster file
        </p>
        <p className="text-[11px] text-slate-400 mt-1">
          Supported Formats: .xlsx, .xls, .csv &bull; Required Columns: Roll Number, Student Name, Department, Shift, Year
        </p>
        
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx, .xls, .csv"
          onChange={handleFileChange}
          className="mt-4 block mx-auto text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#7C3AED] file:text-white hover:file:bg-purple-700 cursor-pointer"
        />

        {validating && (
          <div className="mt-3 flex items-center justify-center gap-2 text-xs text-purple-300 font-semibold">
            <RefreshCw size={14} className="animate-spin" /> Validating rows and checking duplicate records...
          </div>
        )}
      </div>

      {/* Validation Preview Step */}
      {previewData.length > 0 && (
        <div className="bg-[#162345] p-5 rounded-2xl border border-[#23355D] space-y-4 shadow-lg">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-[#23355D] pb-3">
            <div>
              <h4 className="font-serif font-bold text-white text-sm flex items-center gap-2">
                <CheckCircle2 size={17} className="text-emerald-400" /> Excel Validation Preview ({stats.valid} Valid Records Detected)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Review verified student records before committing to database. Only VALID rows will be enrolled.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleClearFile}
                disabled={loading}
                className="bg-[#0D162B] hover:bg-[#111C35] text-slate-300 text-xs font-bold px-3 py-2 rounded-xl border border-[#23355D] cursor-pointer transition-colors"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={loading || stats.valid === 0}
                onClick={handleConfirmImport}
                className="bg-[#10B981] hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-xs px-4 py-2 rounded-xl shadow flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {loading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" /> Saving Members...
                  </>
                ) : (
                  <>
                    Confirm & Save {stats.valid} Members <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Dynamic Summary Badges */}
          <div className="flex flex-wrap items-center gap-2.5 bg-[#0D162B] p-3 rounded-xl border border-[#23355D] text-xs">
            <span className="font-bold text-slate-300">
              Total Rows: <strong className="text-white">{stats.total}</strong>
            </span>
            <span className="text-slate-600">&bull;</span>
            <span className="bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold px-2.5 py-0.5 rounded-lg">
              VALID: {stats.valid}
            </span>
            <span className="bg-amber-950 text-amber-300 border border-amber-800 font-bold px-2.5 py-0.5 rounded-lg">
              DUPLICATE: {stats.duplicate}
            </span>
            <span className="bg-rose-950 text-rose-300 border border-rose-800 font-bold px-2.5 py-0.5 rounded-lg">
              INVALID: {stats.invalid}
            </span>
          </div>

          {/* Detailed Preview Table */}
          <div className="overflow-x-auto max-h-[400px] border border-[#23355D] rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#0D162B] text-slate-300 font-bold sticky top-0 z-10">
                <tr>
                  <th className="p-2.5">Row</th>
                  <th className="p-2.5">Roll Number</th>
                  <th className="p-2.5">Student Name</th>
                  <th className="p-2.5">Department</th>
                  <th className="p-2.5">Shift</th>
                  <th className="p-2.5">Year</th>
                  <th className="p-2.5 text-center">Validation Status</th>
                  <th className="p-2.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23355D]">
                {previewData.map((row, idx) => (
                  <tr 
                    key={idx} 
                    className={`hover:bg-[#111C35] ${
                      row.status === 'VALID' ? 'bg-[#162345]/60' :
                      row.status === 'DUPLICATE' ? 'bg-amber-950/20' :
                      'bg-rose-950/20'
                    }`}
                  >
                    <td className="p-2.5 text-slate-400 font-bold">{row.row}</td>
                    <td className="p-2.5 font-mono font-bold text-amber-300">{row.roll_number || '—'}</td>
                    <td className="p-2.5 font-semibold text-white">{row.student_name || '—'}</td>
                    <td className="p-2.5 text-slate-300">{row.department || '—'}</td>
                    <td className="p-2.5 text-slate-400">{row.shift || 'Shift I'}</td>
                    <td className="p-2.5 text-purple-300">{row.year || 'II Year'}</td>
                    <td className="p-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 ${
                        row.status === 'VALID' ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' :
                        row.status === 'DUPLICATE' ? 'bg-amber-950 text-amber-300 border border-amber-700' :
                        'bg-rose-950 text-rose-300 border border-rose-700'
                      }`}>
                        {row.status === 'VALID' && <Check size={10} />}
                        {row.status === 'DUPLICATE' && <AlertTriangle size={10} />}
                        {row.status === 'INVALID' && <X size={10} />}
                        {row.status}
                      </span>
                    </td>
                    <td className={`p-2.5 text-[11px] ${
                      row.status === 'VALID' ? 'text-slate-500 italic' :
                      row.status === 'DUPLICATE' ? 'text-amber-300 font-medium' :
                      'text-rose-300 font-medium'
                    }`}>
                      {row.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
