from datetime import datetime, date, time, timedelta
import zoneinfo
from flask import Blueprint, request, jsonify
from models import db, Event, Student, AttendanceSession, AttendanceRecord, AttendanceCorrection, Club, ActivityLog, User, Notification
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
            'pending_corrections': [],
            'window_info': window_info,
            'effective_status': window_info['effective_status'],
            'can_mark_attendance': window_info['can_mark_attendance']
        }), 200

    records = AttendanceRecord.query.filter_by(session_id=session.id).all()
    record_ids = [r.id for r in records]
    pending_corrections = AttendanceCorrection.query.filter(
        AttendanceCorrection.record_id.in_(record_ids),
        AttendanceCorrection.review_status == 'PENDING'
    ).all() if record_ids else []

    return jsonify({
        'event': event.to_dict(),
        'session': session.to_dict(),
        'attendance': [r.to_dict() for r in records],
        'pending_corrections': [c.to_dict() for c in pending_corrections],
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
            'message': f'Attendance session is {session.state} and permanently locked. Direct editing is prohibited. Please submit a Correction Request to Coordinator.'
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
    record_ids = [r.id for r in records]
    pending_corrections = AttendanceCorrection.query.filter(
        AttendanceCorrection.record_id.in_(record_ids),
        AttendanceCorrection.review_status == 'PENDING'
    ).all() if record_ids else []
    updated_window = calculate_attendance_window(event, session)
    return jsonify({
        'message': f'Attendance saved successfully. Session status: {session.state}',
        'session': session.to_dict(),
        'event': event.to_dict(),
        'window_info': updated_window,
        'effective_status': updated_window['effective_status'],
        'can_mark_attendance': updated_window['can_mark_attendance'],
        'pending_corrections': [c.to_dict() for c in pending_corrections],
        'attendance': [r.to_dict() for r in records]
    }), 200

# STRICT CORRECTION ELIGIBILITY & AUTHORIZATION
@attendance_bp.route('/corrections/request', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def request_attendance_correction():
    data = request.get_json() or {}
    record_id = data.get('record_id')
    event_id = data.get('event_id')
    student_id = data.get('student_id')
    requested_status = 'PRESENT' if data.get('requested_status') == 'PRESENT' else 'ABSENT'
    reason = data.get('reason', '').strip()

    if not reason:
        return jsonify({
            'code': 'REASON_REQUIRED',
            'message': 'A valid official reason is required for submitting an attendance correction request.'
        }), 400

    current_user = get_current_user()

    record = None
    session = None
    event = None

    if record_id:
        record = AttendanceRecord.query.get(record_id)
        if record:
            session = record.session
            event = session.event if session else None
    elif event_id and student_id:
        event = Event.query.get(event_id)
        session = AttendanceSession.query.filter_by(event_id=event_id).first()
        if session:
            record = AttendanceRecord.query.filter_by(session_id=session.id, student_id=student_id).first()

    # 1. Validate existence
    if not record or not session or not event:
        return jsonify({
            'code': 'RECORD_NOT_FOUND',
            'message': 'Attendance record not found for the specified student and program.'
        }), 404

    # 2. Club ownership validation
    if current_user.role == 'CLUB_ADMIN':
        if event.club_id != current_user.club_id or record.student.club_id != current_user.club_id:
            return jsonify({
                'code': 'UNAUTHORIZED_CLUB_ACCESS',
                'message': 'Unauthorized: You can only request corrections for your own club members and events.'
            }), 403

    # 3. CRITICAL RULE: Session MUST be SUBMITTED
    if session.state not in ['SUBMITTED', 'COMPLETED']:
        return jsonify({
            'code': 'CORRECTION_NOT_ALLOWED',
            'message': 'Correction requests are available only for submitted attendance. If attendance was not submitted, correction cannot be requested.'
        }), 400

    # 4. CRITICAL RULE: Only PRESENT or ABSENT submitted records can be corrected
    if record.status not in ['PRESENT', 'ABSENT']:
        return jsonify({
            'code': 'CORRECTION_NOT_ALLOWED',
            'message': 'Cannot create correction request for unmarked attendance. Only submitted PRESENT or ABSENT records can be corrected.'
        }), 400

    # 5. Validate status change
    if record.status == requested_status:
        return jsonify({
            'code': 'INVALID_STATUS_CHANGE',
            'message': f'Student is already marked as {record.status}. Requested status must be different.'
        }), 400

    # 6. Duplicate pending check: Prevent multiple pending requests for same record
    existing_pending = AttendanceCorrection.query.filter_by(
        record_id=record.id,
        review_status='PENDING'
    ).first()

    if existing_pending:
        return jsonify({
            'code': 'CORRECTION_ALREADY_PENDING',
            'message': 'A correction request is already pending for this student.'
        }), 400

    correction = AttendanceCorrection(
        record_id=record.id,
        requested_by_user_id=current_user.id,
        previous_status=record.status,
        requested_status=requested_status,
        reason=reason,
        review_status='PENDING'
    )
    db.session.add(correction)
    db.session.flush() # Populate correction.id

    # Create real in-app notifications for all active Coordinators
    from models import Notification
    coordinators = User.query.filter_by(role='COORDINATOR', is_active=True).all()
    for coord in coordinators:
        notif = Notification(
            recipient_user_id=coord.id,
            type='CORRECTION_REQUESTED',
            title='New Attendance Correction Request',
            message=f"{event.club.name} submitted attendance correction request #{correction.id} for {record.student.student_name} ({record.status} → {requested_status}).",
            club_id=event.club_id,
            program_id=event.id,
            student_id=record.student_id,
            correction_request_id=correction.id
        )
        db.session.add(notif)
    
    log = ActivityLog(
        user_id=current_user.id,
        action="CORRECTION_REQUEST_CREATED",
        details=f"Correction requested for student {record.student.student_name} ({record.student.roll_number}): {record.status} -> {requested_status}. Reason: {reason}"
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({
        'message': 'Attendance correction request submitted to Coordinator successfully.',
        'correction': correction.to_dict()
    }), 201

@attendance_bp.route('/corrections', methods=['GET'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def get_corrections():
    corrections = AttendanceCorrection.query.order_by(AttendanceCorrection.requested_at.desc()).all()
    return jsonify([c.to_dict() for c in corrections]), 200

@attendance_bp.route('/corrections/review/<int:correction_id>', methods=['POST'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def review_attendance_correction(correction_id):
    correction = AttendanceCorrection.query.get(correction_id)
    if not correction:
        return jsonify({'message': 'Correction request not found'}), 404

    data = request.get_json() or {}
    decision = data.get('decision', 'APPROVED').upper() # 'APPROVED' or 'REJECTED'

    current_user = get_current_user()
    correction.reviewed_by_user_id = current_user.id
    correction.review_status = decision
    correction.reviewed_at = datetime.utcnow()

    if decision == 'APPROVED':
        record = AttendanceRecord.query.get(correction.record_id)
        if record:
            record.status = correction.requested_status

    event = correction.record.session.event if correction.record and correction.record.session else None
    student = correction.record.student if correction.record else None
    student_name = student.student_name if student else 'Student'
    roll_no = student.roll_number if student else ''
    event_title = event.title if event else 'Program'
    club_id = event.club_id if event else None

    # Send in-app notification to the Club Admin who submitted the correction
    recipient_id = correction.requested_by_user_id
    if not recipient_id and club_id:
        club_admin = User.query.filter_by(club_id=club_id, role='CLUB_ADMIN', is_active=True).first()
        if club_admin:
            recipient_id = club_admin.id

    if recipient_id:
        notif_type = 'CORRECTION_APPROVED' if decision == 'APPROVED' else 'CORRECTION_REJECTED'
        notif_title = f"Attendance Correction {decision.title()}"
        if decision == 'APPROVED':
            msg = f"Attendance correction for {student_name} ({roll_no}) in '{event_title}' was APPROVED by Coordinator."
        else:
            msg = f"Attendance correction for {student_name} ({roll_no}) in '{event_title}' was REJECTED by Coordinator."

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
        user_id=current_user.id,
        action=f"CORRECTION_{decision}",
        details=f"Coordinator reviewed correction request #{correction_id}: {decision} for student {student_name} ({roll_no})."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': f'Correction request {decision.lower()} successfully.', 'correction': correction.to_dict()}), 200
