from datetime import datetime, date, time, timedelta
import zoneinfo
from flask import Blueprint, request, jsonify
from models import db, Event, Student, AttendanceSession, AttendanceRecord, Club, ActivityLog, User
from utils.auth import get_current_user, role_required, enforce_club_access

try:
    IST = zoneinfo.ZoneInfo("Asia/Kolkata")
except Exception:
    import pytz
    IST = pytz.timezone("Asia/Kolkata")

attendance_bp = Blueprint('attendance', __name__, url_prefix='/api/attendance')

def parse_start_time(event_time_str):
    if not event_time_str:
        return time(10, 0)
    raw = event_time_str.split('-')[0].strip()
    for fmt in ["%I:%M %p", "%I:%M%p", "%H:%M", "%I %p"]:
        try:
            return datetime.strptime(raw, fmt).time()
        except ValueError:
            pass
    return time(10, 0)

def calculate_attendance_window(event, session=None):
    now_ist = datetime.now(IST)
    ev_date = event.event_date if isinstance(event.event_date, date) else date.today()
    start_t = parse_start_time(event.event_time)
    start_dt = datetime.combine(ev_date, start_t, tzinfo=IST)
    deadline_dt = start_dt + timedelta(hours=2)

    # Determine window status: 'NOT_STARTED', 'OPEN', 'CLOSED'
    if now_ist < start_dt:
        window_status = 'NOT_STARTED'
        seconds_remaining = int((start_dt - now_ist).total_seconds())
    elif start_dt <= now_ist < deadline_dt:
        window_status = 'OPEN'
        seconds_remaining = int((deadline_dt - now_ist).total_seconds())
    else:
        window_status = 'CLOSED'
        seconds_remaining = 0

    # Determine effective session status
    if session and session.state == 'SUBMITTED':
        effective_status = 'SUBMITTED'
        can_mark = False
    elif session and session.state == 'LOCKED':
        effective_status = 'LOCKED'
        can_mark = False
    else:
        if window_status == 'NOT_STARTED':
            effective_status = 'NOT_STARTED'
            can_mark = False
        elif window_status == 'OPEN':
            effective_status = 'OPEN'
            can_mark = True
        else: # CLOSED
            effective_status = 'MISSED'
            can_mark = False

    return {
        'server_time': now_ist.strftime('%Y-%m-%d %I:%M:%S %p'),
        'server_time_iso': now_ist.isoformat(),
        'start_time_iso': start_dt.isoformat(),
        'deadline_time_iso': deadline_dt.isoformat(),
        'start_time_display': start_dt.strftime('%I:%M %p'),
        'deadline_time_display': deadline_dt.strftime('%I:%M %p'),
        'window_status': window_status,
        'effective_status': effective_status,
        'can_mark_attendance': can_mark,
        'seconds_remaining': seconds_remaining
    }

@attendance_bp.route('/event/<int:event_id>', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def get_event_attendance(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Event not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    session = AttendanceSession.query.filter_by(event_id=event_id).first()
    window_info = calculate_attendance_window(event, session)

    if not session:
        return jsonify({
            'event': event.to_dict(),
            'session': {'id': None, 'event_id': event_id, 'state': 'DRAFT', 'session_date': None, 'total_records': 0, 'present_count': 0, 'absent_count': 0},
            'attendance': [],
            'window_info': window_info,
            'effective_status': window_info['effective_status'],
            'can_mark_attendance': window_info['can_mark_attendance']
        }), 200

    records = AttendanceRecord.query.filter_by(session_id=session.id).all()

    return jsonify({
        'event': event.to_dict(),
        'session': session.to_dict(),
        'attendance': [r.to_dict() for r in records],
        'window_info': window_info,
        'effective_status': window_info['effective_status'],
        'can_mark_attendance': window_info['can_mark_attendance']
    }), 200

@attendance_bp.route('/event/<int:event_id>', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def save_event_attendance(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Event not found'}), 404

    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    current_user = get_current_user()
    session = AttendanceSession.query.filter_by(event_id=event_id).first()
    
    # 1. Permanent Submission Lock
    if session and session.state in ['SUBMITTED', 'LOCKED']:
        return jsonify({
            'code': 'ATTENDANCE_SESSION_LOCKED',
            'message': f'Attendance session is {session.state} and permanently locked.'
        }), 403

    # 2. Strict 2-Hour Window Validation (Asia/Kolkata)
    window_info = calculate_attendance_window(event, session)
    if current_user.role == 'CLUB_ADMIN':
        if window_info['window_status'] == 'NOT_STARTED':
            return jsonify({
                'code': 'ATTENDANCE_NOT_STARTED',
                'message': f'Attendance has not started yet. Opens at {window_info["start_time_display"]}.'
            }), 403
        elif window_info['window_status'] == 'CLOSED':
            return jsonify({
                'code': 'ATTENDANCE_WINDOW_CLOSED',
                'message': f'Attendance window has closed. Attendance was open for 2 hours and ended at {window_info["deadline_time_display"]}.'
            }), 403

    data = request.get_json() or {}
    updates = data.get('attendance', [])
    action = data.get('action', 'SAVE') # 'SAVE', 'SUBMIT', 'LOCK'

    if not session:
        session = AttendanceSession(
            event_id=event_id,
            marked_by_user_id=current_user.id if current_user else None,
            state='DRAFT'
        )
        db.session.add(session)
        db.session.commit()

    # Process updates (PRESENT, ABSENT, or UNMARKED)
    for item in updates:
        student_id = item.get('student_id')
        if not student_id:
            continue
        raw_status = item.get('status', 'UNMARKED')
        status = 'PRESENT' if raw_status == 'PRESENT' else ('ABSENT' if raw_status == 'ABSENT' else 'UNMARKED')
        remarks = item.get('remarks', '')

        record = AttendanceRecord.query.filter_by(session_id=session.id, student_id=student_id).first()
        if record:
            record.status = status
            record.remarks = remarks
            record.marked_at = datetime.utcnow()
        else:
            record = AttendanceRecord(
                session_id=session.id,
                student_id=student_id,
                status=status,
                remarks=remarks,
                marked_at=datetime.utcnow()
            )
            db.session.add(record)

    if action == 'SUBMIT':
        session.state = 'SUBMITTED'
        event.status = 'COMPLETED'
        action_name = "ATTENDANCE_SUBMITTED"
    elif action == 'LOCK':
        session.state = 'LOCKED'
        event.status = 'COMPLETED'
        action_name = "ATTENDANCE_LOCKED"
    elif action == 'SAVE':
        session.state = 'DRAFT'
        action_name = "ATTENDANCE_DRAFT_SAVED"

    log = ActivityLog(
        user_id=current_user.id if current_user else None,
        action=action_name,
        details=f"Attendance session for event '{event.title}' marked as {session.state}."
    )
    db.session.add(log)
    db.session.commit()

    records = AttendanceRecord.query.filter_by(session_id=session.id).all()
    updated_window = calculate_attendance_window(event, session)
    return jsonify({
        'message': f'Attendance saved successfully. Session status: {session.state}',
        'session': session.to_dict(),
        'event': event.to_dict(),
        'window_info': updated_window,
        'effective_status': updated_window['effective_status'],
        'can_mark_attendance': updated_window['can_mark_attendance'],
        'attendance': [r.to_dict() for r in records]
    }), 200
