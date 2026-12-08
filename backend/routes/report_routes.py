import io
import re
from datetime import datetime, date
from flask import Blueprint, request, jsonify, send_file
from models import db, Event, Student, AttendanceSession, AttendanceRecord, AttendanceCorrection, Club, User, DispatchRecord, ActivityLog, Notification
from utils.auth import role_required, enforce_club_access, get_current_user
from utils.pdf_generator import generate_attendance_sheet_pdf, generate_official_od_pdf, generate_analytics_pdf
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

report_bp = Blueprint('report', __name__, url_prefix='/api/reports')

def sanitize_filename(name):
    clean = re.sub(r'[^a-zA-Z0-9_\-]', '_', str(name))
    return re.sub(r'_+', '_', clean).strip('_')


# 1. Dedicated Attendance Sheet PDF Endpoint (2 Signatures)
@report_bp.route('/attendance-sheet-pdf/<int:event_id>', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def download_attendance_sheet_pdf(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Event not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    club = Club.query.get(event.club_id)
    session = AttendanceSession.query.filter_by(event_id=event_id).first()
    
    records_list = []
    if session:
        records = AttendanceRecord.query.filter_by(session_id=session.id).all()
        records_list = [r.to_dict() for r in records]
    else:
        students = Student.query.filter_by(club_id=event.club_id, status='ACTIVE').all()
        records_list = [{'roll_number': s.roll_number, 'student_name': s.student_name, 'department': s.department, 'shift': s.shift, 'status': 'PRESENT'} for s in students]

    pdf_bytes = generate_attendance_sheet_pdf(event, club, records_list)
    safe_club = sanitize_filename(club.name)
    safe_prog = sanitize_filename(event.title)
    filename = f"BHC_Attendance_Sheet_{safe_club}_{safe_prog}_{event.event_date.strftime('%Y%m%d')}.pdf"
    
    return send_file(io.BytesIO(pdf_bytes), mimetype='application/pdf', as_attachment=True, download_name=filename)

# 2. Official BHC OD Request PDF Endpoint (STRICTLY PRESENT STUDENTS ONLY)
@report_bp.route('/official-od-pdf/<int:event_id>', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def download_official_od_pdf(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Program not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    club = Club.query.get(event.club_id)
    session = AttendanceSession.query.filter_by(event_id=event_id).first()

    if not session or session.state not in ('SUBMITTED', 'LOCKED'):
        return jsonify({'message': 'Attendance must be submitted before generating the OD report.'}), 400

    records = AttendanceRecord.query.filter_by(session_id=session.id).all()
    present_records = [r.to_dict() for r in records if r.status == 'PRESENT']

    if len(present_records) == 0:
        return jsonify({'message': 'No present students found. OD report cannot be generated.'}), 400

    pdf_bytes = generate_official_od_pdf(event, club, present_records)
    
    safe_club = sanitize_filename(club.name)
    safe_prog = sanitize_filename(event.title)
    ev_date_str = event.event_date.strftime('%Y%m%d') if hasattr(event.event_date, 'strftime') else str(event.event_date)
    filename = f"BHC_OD_Report_{safe_club}_{safe_prog}_{ev_date_str}.pdf"
    
    return send_file(io.BytesIO(pdf_bytes), mimetype='application/pdf', as_attachment=True, download_name=filename)

# 3. Attendance Event Excel Download
@report_bp.route('/event-excel/<int:event_id>', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def download_event_excel(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Program not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    club = Club.query.get(event.club_id)
    session = AttendanceSession.query.filter_by(event_id=event_id).first()

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Attendance Roster"

    header_font = Font(name='Calibri', size=11, bold=True, color='FFFFFF')
    header_fill = PatternFill(start_color='0B192E', end_color='0B192E', fill_type='solid')
    thin_border = Border(left=Side(style='thin', color='CBD5E1'), right=Side(style='thin', color='CBD5E1'), top=Side(style='thin', color='CBD5E1'), bottom=Side(style='thin', color='CBD5E1'))

    ws.append(["DEANERY OF EXTENSION ACTIVITIES"])
    ws.append(["BISHOP HEBER COLLEGE (AUTONOMOUS), TIRUCHIRAPPALLI - 620017"])
    ws.append(["OFFICIAL ATTENDANCE SESSION ROSTER"])
    ws.append([])
    ws.append([f"Club: {club.name} ({club.club_code})", f"Program: {event.title}"])
    ws.append([f"Date: {event.event_date} ({event.event_date.strftime('%A') if hasattr(event.event_date, 'strftime') else ''})", f"Venue: {event.venue}"])
    ws.append([])

    headers = ["S.No", "Roll Number", "Student Name", "Department", "Shift", "Year", "Attendance Status", "Marked Date"]
    ws.append(headers)
    header_row = ws.max_row
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal='center', vertical='center')

    if session:
        records = AttendanceRecord.query.filter_by(session_id=session.id).all()
        for idx, r in enumerate(records, start=1):
            st = r.student
            row_data = [
                idx,
                st.roll_number if st else '',
                st.student_name if st else '',
                st.department if st else '',
                st.shift if st else 'Shift I',
                st.year if st else 'II Year',
                r.status,
                r.marked_at.strftime('%Y-%m-%d %H:%M') if r.marked_at else ''
            ]
            ws.append(row_data)
            current_row = ws.max_row
            for col_idx in range(1, len(row_data) + 1):
                c = ws.cell(row=current_row, column=col_idx)
                c.border = thin_border
                if col_idx in [1, 5, 6, 7]:
                    c.alignment = Alignment(horizontal='center')

    for col in ws.columns:
        max_len = max(len(str(cell.value or '')) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 3, 12)

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    safe_club = sanitize_filename(club.name)
    safe_prog = sanitize_filename(event.title)
    filename = f"BHC_Attendance_{safe_club}_{safe_prog}_{event.event_date}.xlsx"
    return send_file(buffer, mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', as_attachment=True, download_name=filename)

# 4. Comprehensive Multi-Sheet Institutional Analytics Excel Export
@report_bp.route('/analytics-excel', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def download_analytics_excel():
    current_user = get_current_user()
    req_club_id = request.args.get('club_id', type=int)

    if current_user.role == 'CLUB_ADMIN':
        clubs = Club.query.filter_by(id=current_user.club_id).all()
    elif req_club_id:
        clubs = Club.query.filter_by(id=req_club_id).all()
    else:
        clubs = Club.query.order_by(Club.id.asc()).all()

    wb = openpyxl.Workbook()
    wb.remove(wb.active) # Remove default sheet

    header_font = Font(name='Calibri', size=11, bold=True, color='FFFFFF')
    header_fill = PatternFill(start_color='0B192E', end_color='0B192E', fill_type='solid')
    thin_border = Border(left=Side(style='thin', color='CBD5E1'), right=Side(style='thin', color='CBD5E1'), top=Side(style='thin', color='CBD5E1'), bottom=Side(style='thin', color='CBD5E1'))

    def style_table(ws, headers_list):
        h_row = ws.max_row
        for col_idx in range(1, len(headers_list) + 1):
            cell = ws.cell(row=h_row, column=col_idx)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = Alignment(horizontal='center', vertical='center')

    # ==================== SHEET 1: SUMMARY ====================
    ws1 = wb.create_sheet(title="Summary")
    ws1.append(["BISHOP HEBER COLLEGE (AUTONOMOUS), TIRUCHIRAPPALLI"])
    ws1.append(["DEANERY OF EXTENSION ACTIVITIES — ATTENDANCE ANALYTICS SUMMARY"])
    ws1.append([f"Generated on: {datetime.now().strftime('%d-%m-%Y %I:%M %p')}"])
    ws1.append([])

    s1_headers = ["S.No", "Club Code", "Club Name", "Category", "Faculty In-Charge", "Total Members", "Active Members", "Total Programs", "Total Attendance Records", "Present Count", "Absent Count", "Attendance %"]
    ws1.append(s1_headers)
    style_table(ws1, s1_headers)

    for idx, c in enumerate(clubs, start=1):
        total_m = len(c.students)
        active_m = len([s for s in c.students if s.status == 'ACTIVE'])
        total_e = len(c.events)
        all_records = AttendanceRecord.query.join(AttendanceSession).join(Event).filter(Event.club_id == c.id).all()
        present_c = len([a for a in all_records if a.status == 'PRESENT'])
        absent_c = len([a for a in all_records if a.status == 'ABSENT'])
        pct = (present_c / len(all_records) * 100) if all_records else 0.0

        row = [
            idx,
            c.club_code,
            c.name,
            c.category,
            c.club_admins[0].full_name if c.club_admins else f"Staff In-Charge ({c.name})",
            total_m,
            active_m,
            total_e,
            len(all_records),
            present_c,
            absent_c,
            f"{round(pct, 1)}%"
        ]
        ws1.append(row)
        for col_idx in range(1, len(row) + 1):
            ws1.cell(row=ws1.max_row, column=col_idx).border = thin_border

    # ==================== SHEET 2: PROGRAM ANALYTICS ====================
    ws2 = wb.create_sheet(title="Program Analytics")
    ws2.append(["PROGRAM-WISE ATTENDANCE ANALYTICS"])
    ws2.append([])
    s2_headers = ["S.No", "Program Title", "Club Name", "Date", "Venue", "Timing", "Duration", "Total Attendees", "Present", "Absent", "Attendance %", "Lifecycle Status"]
    ws2.append(s2_headers)
    style_table(ws2, s2_headers)

    p_idx = 1
    for c in clubs:
        for ev in c.events:
            session = AttendanceSession.query.filter_by(event_id=ev.id).first()
            records = AttendanceRecord.query.filter_by(session_id=session.id).all() if session else []
            pres = len([r for r in records if r.status == 'PRESENT'])
            absn = len([r for r in records if r.status == 'ABSENT'])
            tot = len(records)
            pct = (pres / tot * 100) if tot > 0 else 0.0
            ev_dict = ev.to_dict()

            row = [
                p_idx,
                ev.title,
                c.name,
                str(ev.event_date),
                ev.venue,
                ev.event_time,
                f"{ev.number_of_days} Day/s",
                tot,
                pres,
                absn,
                f"{round(pct, 1)}%",
                ev_dict.get('lifecycle_status', ev.status)
            ]
            ws2.append(row)
            for col_idx in range(1, len(row) + 1):
                ws2.cell(row=ws2.max_row, column=col_idx).border = thin_border
            p_idx += 1

    # ==================== SHEET 3: MEMBER ANALYTICS ====================
    ws3 = wb.create_sheet(title="Member Analytics")
    ws3.append(["STUDENT MEMBER ATTENDANCE BREAKDOWN"])
    ws3.append([])
    s3_headers = ["S.No", "Roll Number", "Student Name", "Club Name", "Department", "Shift", "Year", "Status", "Programs Attended", "Present Count", "Absent Count", "Attendance %"]
    ws3.append(s3_headers)
    style_table(ws3, s3_headers)

    m_idx = 1
    for c in clubs:
        for st in c.students:
            recs = AttendanceRecord.query.filter_by(student_id=st.id).all()
            pres = len([r for r in recs if r.status == 'PRESENT'])
            absn = len([r for r in recs if r.status == 'ABSENT'])
            tot = len(recs)
            pct = (pres / tot * 100) if tot > 0 else 0.0

            row = [
                m_idx,
                st.roll_number,
                st.student_name,
                c.name,
                st.department,
                st.shift,
                st.year,
                st.status,
                tot,
                pres,
                absn,
                f"{round(pct, 1)}%"
            ]
            ws3.append(row)
            for col_idx in range(1, len(row) + 1):
                ws3.cell(row=ws3.max_row, column=col_idx).border = thin_border
            m_idx += 1

    # ==================== SHEET 4: DEPARTMENT ANALYTICS ====================
    ws4 = wb.create_sheet(title="Department Analytics")
    ws4.append(["DEPARTMENT-WISE ATTENDANCE DISTRIBUTION"])
    ws4.append([])
    s4_headers = ["S.No", "Department", "Total Students", "Total Present", "Total Absent", "Attendance %"]
    ws4.append(s4_headers)
    style_table(ws4, s4_headers)

    dept_map = {}
    for c in clubs:
        for st in c.students:
            d_name = st.department or "General"
            if d_name not in dept_map:
                dept_map[d_name] = {'students': 0, 'present': 0, 'absent': 0}
            dept_map[d_name]['students'] += 1
            for r in AttendanceRecord.query.filter_by(student_id=st.id).all():
                if r.status == 'PRESENT': dept_map[d_name]['present'] += 1
                elif r.status == 'ABSENT': dept_map[d_name]['absent'] += 1

    for idx, (dept, stats) in enumerate(dept_map.items(), start=1):
        tot = stats['present'] + stats['absent']
        pct = (stats['present'] / tot * 100) if tot > 0 else 0.0
        row = [idx, dept, stats['students'], stats['present'], stats['absent'], f"{round(pct, 1)}%"]
        ws4.append(row)
        for col_idx in range(1, len(row) + 1):
            ws4.cell(row=ws4.max_row, column=col_idx).border = thin_border

    # ==================== SHEET 5: MONTHLY TREND ====================
    ws5 = wb.create_sheet(title="Monthly Trend")
    ws5.append(["MONTHLY ATTENDANCE TREND"])
    ws5.append([])
    s5_headers = ["S.No", "Month", "Total Programs", "Total Attendance Records", "Present Count", "Absent Count", "Attendance %"]
    ws5.append(s5_headers)
    style_table(ws5, s5_headers)

    month_map = {}
    for c in clubs:
        for ev in c.events:
            m_key = ev.event_date.strftime('%B %Y') if hasattr(ev.event_date, 'strftime') else 'August 2026'
            if m_key not in month_map:
                month_map[m_key] = {'programs': 0, 'present': 0, 'absent': 0}
            month_map[m_key]['programs'] += 1
            session = AttendanceSession.query.filter_by(event_id=ev.id).first()
            if session:
                for r in AttendanceRecord.query.filter_by(session_id=session.id).all():
                    if r.status == 'PRESENT': month_map[m_key]['present'] += 1
                    elif r.status == 'ABSENT': month_map[m_key]['absent'] += 1

    for idx, (m_key, stats) in enumerate(month_map.items(), start=1):
        tot = stats['present'] + stats['absent']
        pct = (stats['present'] / tot * 100) if tot > 0 else 0.0
        row = [idx, m_key, stats['programs'], tot, stats['present'], stats['absent'], f"{round(pct, 1)}%"]
        ws5.append(row)
        for col_idx in range(1, len(row) + 1):
            ws5.cell(row=ws5.max_row, column=col_idx).border = thin_border

    # Adjust all column widths
    for sheet in [ws1, ws2, ws3, ws4, ws5]:
        for col in sheet.columns:
            max_len = max(len(str(cell.value or '')) for cell in col)
            col_letter = get_column_letter(col[0].column)
            sheet.column_dimensions[col_letter].width = max(max_len + 3, 12)

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    scope_name = sanitize_filename(clubs[0].name) if len(clubs) == 1 else "Institutional"
    filename = f"BHC_Attendance_Analytics_{scope_name}_{datetime.now().strftime('%Y%m%d')}.xlsx"
    return send_file(buffer, mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', as_attachment=True, download_name=filename)

# 5. Analytics PDF Export Endpoint
@report_bp.route('/analytics-pdf', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def download_analytics_pdf():
    current_user = get_current_user()
    req_club_id = request.args.get('club_id', type=int)

    if current_user.role == 'CLUB_ADMIN':
        clubs = Club.query.filter_by(id=current_user.club_id).all()
        report_title = f"{clubs[0].name} Attendance Analytics Report" if clubs else "Club Analytics Report"
    elif req_club_id:
        clubs = Club.query.filter_by(id=req_club_id).all()
        report_title = f"{clubs[0].name} Attendance Analytics Report" if clubs else "Club Analytics Report"
    else:
        clubs = Club.query.order_by(Club.id.asc()).all()
        report_title = "Institutional Club Attendance Analytics Report"

    analytics_data = []
    for c in clubs:
        total_m = len(c.students)
        total_e = len(c.events)
        all_records = AttendanceRecord.query.join(AttendanceSession).join(Event).filter(Event.club_id == c.id).all()
        present_c = len([a for a in all_records if a.status == 'PRESENT'])
        pct = (present_c / len(all_records) * 100) if all_records else 0.0

        analytics_data.append({
            'club_code': c.club_code,
            'club_name': c.name,
            'category': c.category,
            'admin_name': c.club_admins[0].full_name if c.club_admins else f"Staff In-Charge ({c.name})",
            'total_members': total_m,
            'total_events': total_e,
            'overall_attendance_percentage': round(pct, 1)
        })

    pdf_bytes = generate_analytics_pdf(analytics_data, report_title)
    scope_name = sanitize_filename(clubs[0].name) if len(clubs) == 1 else "Institutional"
    filename = f"BHC_Analytics_Report_{scope_name}_{datetime.now().strftime('%Y%m%d')}.pdf"
    return send_file(io.BytesIO(pdf_bytes), mimetype='application/pdf', as_attachment=True, download_name=filename)

# 6. Dispatch Record Audit Logger & Coordinator Submission
@report_bp.route('/send-to-coordinator/<int:event_id>', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def send_to_coordinator(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Program not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    session = AttendanceSession.query.filter_by(event_id=event_id).first()
    if not session or session.state not in ('SUBMITTED', 'LOCKED'):
        return jsonify({'message': 'Attendance must be submitted before sending the OD report to Coordinator.'}), 400

    present_count = AttendanceRecord.query.filter_by(session_id=session.id, status='PRESENT').count()
    if present_count == 0:
        return jsonify({'message': 'No present students found. OD report cannot be dispatched.'}), 400

    current_user = get_current_user()
    coordinators = User.query.filter_by(role='COORDINATOR', is_active=True).all()

    for coord in coordinators:
        dispatch = DispatchRecord(
            sent_by_user_id=current_user.id,
            sent_to_coordinator_id=coord.id,
            club_id=event.club_id,
            event_id=event.id,
            report_type='OFFICIAL_OD_PDF',
            status='DELIVERED'
        )
        db.session.add(dispatch)

        notif = Notification(
            recipient_user_id=coord.id,
            type='OD_DISPATCHED',
            title='Official OD Report Dispatched',
            message=f"Club '{event.club.name if event.club else 'Club'}' submitted Official OD Report for '{event.title}' ({present_count} Present students).",
            club_id=event.club_id,
            program_id=event.id,
            is_read=False
        )
        db.session.add(notif)

    log = ActivityLog(
        user_id=current_user.id,
        action="DISPATCH_OD_REPORT",
        details=f"Dispatched Official OD Report for program '{event.title}' ({present_count} Present students) to Coordinators."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({
        'message': f'OD report for {present_count} present students submitted to Coordinator successfully.',
        'present_count': present_count,
        'coordinators_notified': [c.email for c in coordinators]
    }), 200

# 6b. List Received OD Reports for Coordinator (with direct preview/download/print support)
@report_bp.route('/received-od-reports', methods=['GET'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def get_received_od_reports():
    current_user = get_current_user()
    query = DispatchRecord.query
    if current_user and current_user.role == 'COORDINATOR':
        query = query.filter(
            (DispatchRecord.sent_to_coordinator_id == current_user.id) |
            (DispatchRecord.sent_to_coordinator_id.is_(None))
        )

    records = query.order_by(DispatchRecord.dispatched_at.desc()).all()
    results = []
    seen_event_ids = set()

    for rec in records:
        # For Super Admin (who would otherwise see 4 rows per dispatch, 1 per coordinator), deduplicate by event+timestamp
        if current_user and current_user.role == 'SUPER_ADMIN':
            key = (rec.event_id, rec.dispatched_at.strftime('%Y-%m-%d %H:%M') if rec.dispatched_at else rec.id)
            if key in seen_event_ids:
                continue
            seen_event_ids.add(key)

        ev = rec.event
        clb = rec.club
        if not ev:
            continue

        session = AttendanceSession.query.filter_by(event_id=ev.id).first()
        present_count = AttendanceRecord.query.filter_by(session_id=session.id, status='PRESENT').count() if session else 0
        ev_dict = ev.to_dict()

        results.append({
            'id': rec.id,
            'event_id': ev.id,
            'club_id': rec.club_id,
            'club_name': clb.name if clb else f"Club {rec.club_id}",
            'club_code': clb.club_code if clb else f"CLUB-{rec.club_id:02d}",
            'event_title': ev.title,
            'event_date': ev_dict.get('event_date'),
            'day_of_week': ev_dict.get('day_of_week'),
            'number_of_days': ev.number_of_days or 1,
            'venue': ev.venue,
            'event_time': ev.event_time,
            'sent_by': rec.sent_by.full_name if rec.sent_by else 'Club Admin',
            'dispatched_at': rec.dispatched_at.strftime('%Y-%m-%d %H:%M:%S') if rec.dispatched_at else None,
            'status': rec.status,
            'report_type': rec.report_type,
            'present_count': present_count
        })

    return jsonify({'reports': results}), 200

# 6c. Structured OD Preview JSON for Screen Preview & Direct Browser Print
@report_bp.route('/official-od-preview/<int:event_id>', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def get_official_od_preview(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Program not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    club = Club.query.get(event.club_id)
    session = AttendanceSession.query.filter_by(event_id=event_id).first()

    if not session or session.state not in ('SUBMITTED', 'LOCKED'):
        return jsonify({'message': 'Attendance must be submitted before viewing the OD report.'}), 400

    records = AttendanceRecord.query.filter_by(session_id=session.id).all()
    present_records = [r.to_dict() for r in records if r.status == 'PRESENT']

    return jsonify({
        'event': event.to_dict(),
        'club': club.to_dict() if club else {'id': event.club_id, 'name': f'Club {event.club_id:02d}'},
        'present_students': present_records
    }), 200

# 7. Coordinator Institutional Analytics API
@report_bp.route('/coordinator-analytics', methods=['GET'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def coordinator_analytics():
    clubs = Club.query.order_by(Club.id.asc()).all()
    analytics = []
    
    for c in clubs:
        total_m = len(c.students)
        active_m = len([s for s in c.students if s.status == 'ACTIVE'])
        total_e = len(c.events)
        
        all_records = AttendanceRecord.query.join(AttendanceSession).join(Event).filter(Event.club_id == c.id).all()
        present_c = len([a for a in all_records if a.status == 'PRESENT'])
        absent_c = len([a for a in all_records if a.status == 'ABSENT'])
        pct = (present_c / len(all_records) * 100) if all_records else 0.0

        last_event = Event.query.filter_by(club_id=c.id, status='COMPLETED').order_by(Event.event_date.desc()).first()
        upcoming_event = Event.query.filter_by(club_id=c.id, status='UPCOMING').order_by(Event.event_date.asc()).first()

        analytics.append({
            'club_id': c.id,
            'club_code': c.club_code,
            'club_name': c.name,
            'category': c.category,
            'admin_name': c.club_admins[0].full_name if c.club_admins else f"Staff In-Charge ({c.name})",
            'total_members': total_m,
            'active_members': active_m,
            'total_events': total_e,
            'total_attendance_sessions': len(c.events),
            'total_present': present_c if all_records else 0,
            'total_absent': absent_c if all_records else 0,
            'overall_attendance_percentage': round(pct, 1),
            'average_program_attendance': round(pct, 1),
            'most_recent_program': last_event.title if last_event else 'None',
            'upcoming_program': upcoming_event.title if upcoming_event else 'None'
        })

    return jsonify({'clubs_analytics': analytics}), 200

# 8. CORRECTION REQUESTS WORKFLOW (DATABASE PERSISTED & AUDIT LOGGED)
@report_bp.route('/correction-requests', methods=['GET'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def get_correction_requests():
    db_corrections = AttendanceCorrection.query.order_by(AttendanceCorrection.requested_at.desc()).all()
    return jsonify([c.to_dict() for c in db_corrections]), 200

@report_bp.route('/correction-requests/<int:req_id>/action', methods=['POST'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def handle_correction_action(req_id):
    current_user = get_current_user()
    data = request.get_json() or {}
    action = data.get('action', 'APPROVE').upper()
    rejection_reason = data.get('rejection_reason', '').strip()
    decision_status = 'APPROVED' if action == 'APPROVE' else 'REJECTED'

    correction = AttendanceCorrection.query.get(req_id)
    if not correction:
        return jsonify({'message': 'Correction request not found'}), 404

    correction.review_status = decision_status
    correction.reviewed_by_user_id = current_user.id if current_user else 1
    correction.reviewed_at = datetime.utcnow()

    event = correction.record.session.event if correction.record and correction.record.session else None
    student = correction.record.student if correction.record else None
    student_name = student.student_name if student else 'Student'
    roll_no = student.roll_number if student else ''
    event_title = event.title if event else 'Program'
    club_id = event.club_id if event else None

    if action == 'APPROVE' and correction.record:
        correction.record.status = correction.requested_status
        correction.record.marked_at = datetime.utcnow()

    # Send in-app notification to the Club Admin who submitted or belongs to the club
    recipient_id = correction.requested_by_user_id
    if not recipient_id and club_id:
        club_admin = User.query.filter_by(club_id=club_id, role='CLUB_ADMIN', is_active=True).first()
        if club_admin:
            recipient_id = club_admin.id

    if recipient_id:
        notif_type = 'CORRECTION_APPROVED' if action == 'APPROVE' else 'CORRECTION_REJECTED'
        notif_title = f"Attendance Correction {decision_status.title()}"
        if action == 'APPROVE':
            msg = f"Attendance correction for {student_name} ({roll_no}) in '{event_title}' was APPROVED by Coordinator."
        else:
            reason_text = f" Reason: {rejection_reason}" if rejection_reason else ""
            msg = f"Attendance correction for {student_name} ({roll_no}) in '{event_title}' was REJECTED by Coordinator.{reason_text}"

        notif = Notification(
            recipient_user_id=recipient_id,
            type=notif_type,
            title=notif_title,
            message=msg,
            club_id=club_id,
            program_id=event.id if event else None,
            student_id=student.id if student else None,
            correction_request_id=correction.id,
            is_read=False
        )
        db.session.add(notif)

    log = ActivityLog(
        user_id=current_user.id if current_user else 1,
        action=f"CORRECTION_REQUEST_{decision_status}",
        details=f"Coordinator reviewed correction request #{req_id} for student {student_name} ({roll_no}) -> {decision_status}. {('Reason: ' + rejection_reason) if rejection_reason else ''}"
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({
        'message': f'Correction request #{req_id} has been {decision_status}. Attendance record updated, Club Admin notified, and audit log created.',
        'correction': correction.to_dict()
    }), 200

# 9. REAL DATABASE ANALYTICS METADATA (DEPARTMENT & MONTHLY AGGREGATIONS)
@report_bp.route('/analytics-meta', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def get_analytics_meta():
    students = Student.query.all()
    events = Event.query.all()
    records = AttendanceRecord.query.all()

    # Department breakdown from live records
    dept_map = {}
    for st in students:
        d = st.department or 'General'
        if d not in dept_map:
            dept_map[d] = {'department': d, 'members': 0, 'student_ids': []}
        dept_map[d]['members'] += 1
        dept_map[d]['student_ids'].append(st.id)

    dept_list = []
    for d, val in dept_map.items():
        d_records = AttendanceRecord.query.filter(AttendanceRecord.student_id.in_(val['student_ids'])).all() if val['student_ids'] else []
        pres = len([r for r in d_records if r.status == 'PRESENT'])
        tot = len(d_records)
        pct = round((pres / tot * 100), 1) if tot > 0 else 0.0
        dept_list.append({
            'department': d,
            'members': val['members'],
            'total_records': tot,
            'present_count': pres,
            'absent_count': tot - pres,
            'attendance_percentage': pct
        })
    dept_list.sort(key=lambda x: x['members'], reverse=True)

    # Monthly breakdown from live records
    months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    monthly_list = []
    for m_idx, m_name in enumerate(months, 1):
        m_events = [e for e in events if hasattr(e.event_date, 'month') and e.event_date.month == m_idx]
        m_event_ids = [e.id for e in m_events]
        m_sessions = AttendanceSession.query.filter(AttendanceSession.event_id.in_(m_event_ids)).all() if m_event_ids else []
        m_session_ids = [s.id for s in m_sessions]
        m_records = AttendanceRecord.query.filter(AttendanceRecord.session_id.in_(m_session_ids)).all() if m_session_ids else []
        pres = len([r for r in m_records if r.status == 'PRESENT'])
        tot = len(m_records)
        pct = round((pres / tot * 100), 1) if tot > 0 else 0.0

        if len(m_events) > 0 or tot > 0 or m_idx <= datetime.now().month:
            monthly_list.append({
                'month': f"{m_name} 2026",
                'month_name': m_name,
                'total_programs': len(m_events),
                'total_records': tot,
                'present_count': pres,
                'absent_count': tot - pres,
                'attendance_percentage': pct
            })

    return jsonify({
        'departments': dept_list,
        'monthly': monthly_list
    }), 200

