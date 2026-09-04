import os
import secrets
import csv
import io
import re
from datetime import datetime, date, time, timedelta
from flask import Blueprint, request, jsonify, current_app
from werkzeug.utils import secure_filename
from sqlalchemy.exc import IntegrityError
from models import db, Club, Student, Event, AttendanceSession, AttendanceRecord, ActivityLog, IST, parse_event_start_time
from utils.auth import get_current_user, role_required, enforce_club_access
import openpyxl

ALLOWED_IMAGE_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

def allowed_image(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_IMAGE_EXTENSIONS

club_bp = Blueprint('club', __name__, url_prefix='/api/club')

# 1. GET MEMBERS — STRICT BACKEND CLUB ISOLATION
@club_bp.route('/members', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def get_members():
    current_user = get_current_user()

    if current_user.role == 'CLUB_ADMIN':
        club_id = current_user.club_id
    else:
        club_id = request.args.get('club_id', type=int) or 1

    if not club_id:
        return jsonify({'message': 'club_id is required'}), 400

    authorized, err_msg = enforce_club_access(club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    members = Student.query.filter_by(club_id=club_id).order_by(Student.roll_number.asc()).all()
    return jsonify([m.to_dict() for m in members]), 200

# 2. ADD MEMBER MANUALLY
@club_bp.route('/members', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def add_member():
    data = request.get_json() or {}
    current_user = get_current_user()

    if current_user.role == 'CLUB_ADMIN':
        club_id = current_user.club_id
    else:
        club_id = data.get('club_id') or 1

    if not club_id:
        return jsonify({'message': 'Valid club_id is required'}), 400

    authorized, err_msg = enforce_club_access(club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    roll_no = data.get('roll_number', '').strip().upper()
    name = data.get('student_name', '').strip()
    dept = data.get('department', '').strip()
    shift = data.get('shift', 'Shift I').strip()
    year = data.get('year', 'II Year').strip()
    email = data.get('email', '').strip().lower()
    phone = data.get('phone', '').strip()

    if not roll_no or not name or not dept:
        return jsonify({'message': 'Roll Number, Student Name, and Department are required'}), 400

    existing = Student.query.filter_by(club_id=club_id, roll_number=roll_no).first()
    if existing:
        return jsonify({'message': f'Student with Roll No {roll_no} is already enrolled in this club'}), 400

    student = Student(
        club_id=club_id,
        roll_number=roll_no,
        student_name=name,
        department=dept,
        shift=shift,
        year=year,
        email=email if email else f"demo_{roll_no.lower()}@bhc.edu.in",
        phone=phone if phone else "9842400000",
        status='ACTIVE'
    )
    db.session.add(student)
    db.session.commit()

    log = ActivityLog(
        user_id=current_user.id,
        action="ADD_STUDENT_MEMBER",
        details=f"Added student {name} ({roll_no}) to Club ID {club_id}"
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': 'Student added successfully', 'student': student.to_dict()}), 201

# 3. EDIT STUDENT DETAILS (MEMBER MANAGEMENT)
@club_bp.route('/members/<int:student_id>', methods=['PUT'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def update_member(student_id):
    student = Student.query.get(student_id)
    if not student:
        return jsonify({'message': 'Student record not found'}), 404

    authorized, err_msg = enforce_club_access(student.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    data = request.get_json() or {}
    new_name = data.get('student_name', '').strip()
    new_roll = data.get('roll_number', '').strip().upper()
    new_dept = data.get('department', '').strip()
    new_shift = data.get('shift', '').strip()
    new_year = data.get('year', '').strip()
    new_email = data.get('email', '').strip().lower()
    new_phone = data.get('phone', '').strip()

    if not new_name or not new_roll or not new_dept:
        return jsonify({'message': 'Student Name, Roll Number, and Department are required fields.'}), 400

    # Validate duplicate roll number within the same club
    if new_roll != student.roll_number:
        dup = Student.query.filter_by(club_id=student.club_id, roll_number=new_roll).first()
        if dup and dup.id != student.id:
            return jsonify({'message': f'Student with Roll Number {new_roll} already exists in this club.'}), 400
        student.roll_number = new_roll

    student.student_name = new_name
    student.department = new_dept
    if new_shift:
        student.shift = new_shift
    if new_year:
        student.year = new_year
    if new_email:
        student.email = new_email
    if new_phone:
        student.phone = new_phone

    db.session.commit()

    current_user = get_current_user()
    log = ActivityLog(
        user_id=current_user.id if current_user else None,
        action="UPDATE_STUDENT_MEMBER",
        details=f"Updated details for member {student.student_name} ({student.roll_number}) in Club ID {student.club_id}."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': 'Member details updated successfully.', 'student': student.to_dict()}), 200

# 4. TOGGLE STUDENT STATUS (ACTIVE/INACTIVE)
@club_bp.route('/members/<int:student_id>/toggle-status', methods=['PATCH'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def toggle_member_status(student_id):
    student = Student.query.get(student_id)
    if not student:
        return jsonify({'message': 'Student record not found'}), 404

    authorized, err_msg = enforce_club_access(student.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    new_status = 'INACTIVE' if student.status == 'ACTIVE' else 'ACTIVE'
    student.status = new_status
    db.session.commit()

    current_user = get_current_user()
    log = ActivityLog(
        user_id=current_user.id if current_user else None,
        action="TOGGLE_STUDENT_STATUS",
        details=f"Student {student.student_name} ({student.roll_number}) status updated to {new_status}."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': f'Student status updated to {new_status}. Historical attendance records preserved.', 'student': student.to_dict()}), 200

# 5. ROBUST EXCEL & CSV ROSTER PARSING & VALIDATION ENGINE
def normalize_cell_value(val):
    if val is None:
        return ''
    if isinstance(val, float):
        if val.is_integer():
            return str(int(val)).strip()
        return str(val).strip()
    return str(val).strip()

def parse_uploaded_roster(file_obj, filename):
    filename_lower = filename.lower()
    raw_rows = []

    if filename_lower.endswith('.csv'):
        content = file_obj.read()
        for enc in ['utf-8-sig', 'utf-8', 'latin-1', 'cp1252']:
            try:
                decoded = content.decode(enc)
                reader = csv.reader(io.StringIO(decoded))
                for idx, r in enumerate(reader, start=1):
                    raw_rows.append((idx, [normalize_cell_value(c) for c in r]))
                break
            except Exception:
                continue
    else:
        wb = openpyxl.load_workbook(file_obj, data_only=True)
        sheet = wb.active
        for idx, r in enumerate(sheet.iter_rows(values_only=True), start=1):
            raw_rows.append((idx, [normalize_cell_value(c) for c in r]))

    if not raw_rows:
        return [], []

    # First row is headers
    headers_row = raw_rows[0][1]
    data_rows = raw_rows[1:]
    return headers_row, data_rows

def map_roster_headers(header_cells):
    mapping = {}
    for idx, h in enumerate(header_cells):
        clean_h = re.sub(r'[^a-zA-Z0-9]', '', str(h).lower())
        if clean_h in ['rollnumber', 'rollno', 'roll', 'regno', 'registernumber', 'registerno', 'regnumber']:
            mapping['roll_number'] = idx
        elif clean_h in ['studentname', 'name', 'fullname', 'student']:
            mapping['student_name'] = idx
        elif clean_h in ['department', 'dept', 'major', 'branch']:
            mapping['department'] = idx
        elif clean_h in ['shift', 'section']:
            mapping['shift'] = idx
        elif clean_h in ['year', 'classyear', 'studyyear']:
            mapping['year'] = idx
        elif clean_h in ['email', 'emailid', 'mail']:
            mapping['email'] = idx
        elif clean_h in ['phone', 'mobile', 'contact', 'phonenumber', 'mobilenumber']:
            mapping['phone'] = idx

    # Fallback to positional defaults if not found
    if 'roll_number' not in mapping and len(header_cells) > 0:
        mapping['roll_number'] = 0
    if 'student_name' not in mapping and len(header_cells) > 1:
        mapping['student_name'] = 1
    if 'department' not in mapping and len(header_cells) > 2:
        mapping['department'] = 2
    if 'shift' not in mapping and len(header_cells) > 3:
        mapping['shift'] = 3
    if 'year' not in mapping and len(header_cells) > 4:
        mapping['year'] = 4
    if 'email' not in mapping and len(header_cells) > 5:
        mapping['email'] = 5
    if 'phone' not in mapping and len(header_cells) > 6:
        mapping['phone'] = 6

    return mapping

def process_and_validate_roster(club_id, file_obj, filename):
    headers_row, data_rows = parse_uploaded_roster(file_obj, filename)
    header_map = map_roster_headers(headers_row)

    seen_in_file = set()
    validated_rows = []
    valid_students_to_add = []

    for row_num, row_cells in data_rows:
        # Check if completely empty row (ignore without terminating)
        if not any(bool(c) for c in row_cells):
            continue

        def get_val(key, default=''):
            idx = header_map.get(key)
            if idx is not None and idx < len(row_cells):
                v = row_cells[idx]
                return v if v else default
            return default

        raw_roll = get_val('roll_number')
        roll_no = raw_roll.upper()
        name = get_val('student_name')
        dept = get_val('department')
        shift = get_val('shift', 'Shift I')
        year = get_val('year', 'II Year')
        email = get_val('email')
        phone = get_val('phone', '9842400000')

        if not email and roll_no:
            email = f"demo_{roll_no.lower()}@bhc.edu.in"

        status = 'VALID'
        reason = '-'

        if not roll_no:
            status = 'INVALID'
            reason = 'Missing Roll Number'
        elif not name:
            status = 'INVALID'
            reason = 'Missing Student Name'
        elif not dept:
            status = 'INVALID'
            reason = 'Missing Department'
        elif roll_no in seen_in_file:
            status = 'DUPLICATE'
            reason = 'Duplicate Roll Number found in uploaded file.'
        else:
            seen_in_file.add(roll_no)
            existing_db = Student.query.filter_by(club_id=club_id, roll_number=roll_no).first()
            if existing_db:
                status = 'DUPLICATE'
                reason = 'Roll Number already exists in this club.'

        row_item = {
            'row': row_num,
            'roll_number': roll_no,
            'student_name': name,
            'department': dept,
            'shift': shift,
            'year': year,
            'email': email,
            'phone': phone,
            'status': status,
            'reason': reason
        }
        validated_rows.append(row_item)

        if status == 'VALID':
            valid_students_to_add.append(row_item)

    total_detected = len(validated_rows)
    valid_count = len([r for r in validated_rows if r['status'] == 'VALID'])
    duplicate_count = len([r for r in validated_rows if r['status'] == 'DUPLICATE'])
    invalid_count = len([r for r in validated_rows if r['status'] == 'INVALID'])

    return {
        'rows': validated_rows,
        'valid_students': valid_students_to_add,
        'total_rows': total_detected,
        'valid_count': valid_count,
        'duplicate_count': duplicate_count,
        'invalid_count': invalid_count
    }

# 5a. PREVIEW & VALIDATE EXCEL ROSTER
@club_bp.route('/members/validate-excel', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def validate_members_excel():
    current_user = get_current_user()
    if current_user.role == 'CLUB_ADMIN':
        club_id = current_user.club_id
    else:
        club_id = request.form.get('club_id', type=int) or 1

    if not club_id:
        return jsonify({'message': 'Valid club_id is required'}), 400

    authorized, err_msg = enforce_club_access(club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    if 'file' not in request.files:
        return jsonify({'message': 'Excel file is required'}), 400

    file = request.files['file']
    if not file.filename.endswith(('.xlsx', '.xls', '.csv')):
        return jsonify({'message': 'Only .xlsx, .xls or .csv files are allowed'}), 400

    try:
        report = process_and_validate_roster(club_id, file, file.filename)
        return jsonify({
            'preview': report['rows'],
            'total_rows': report['total_rows'],
            'valid_count': report['valid_count'],
            'duplicate_count': report['duplicate_count'],
            'invalid_count': report['invalid_count']
        }), 200
    except Exception as e:
        return jsonify({'message': f'Failed to process file: {str(e)}'}), 400

# 5b. CONFIRM & BATCH IMPORT EXCEL ROSTER
@club_bp.route('/members/import-excel', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def import_members_excel():
    current_user = get_current_user()
    
    if current_user.role == 'CLUB_ADMIN':
        club_id = current_user.club_id
    else:
        club_id = request.form.get('club_id', type=int) or 1

    if not club_id:
        return jsonify({'message': 'Valid club_id is required'}), 400

    authorized, err_msg = enforce_club_access(club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    if 'file' not in request.files:
        return jsonify({'message': 'Excel file is required'}), 400

    file = request.files['file']
    if not file.filename.endswith(('.xlsx', '.xls', '.csv')):
        return jsonify({'message': 'Only .xlsx, .xls or .csv files are allowed'}), 400

    try:
        report = process_and_validate_roster(club_id, file, file.filename)
        valid_students = report['valid_students']

        added_count = 0
        skipped_count = report['duplicate_count'] + report['invalid_count']

        for item in valid_students:
            # Double check database duplicate prevention before insert
            existing = Student.query.filter_by(club_id=club_id, roll_number=item['roll_number']).first()
            if existing:
                skipped_count += 1
                continue

            student = Student(
                club_id=club_id,
                roll_number=item['roll_number'],
                student_name=item['student_name'],
                department=item['department'],
                shift=item['shift'],
                year=item['year'],
                email=item['email'],
                phone=item['phone'],
                status='ACTIVE'
            )
            db.session.add(student)
            added_count += 1

        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            return jsonify({'message': 'Database integrity constraint prevented duplicate student enrollment.'}), 400

        log = ActivityLog(
            user_id=current_user.id if current_user else None,
            action="BATCH_IMPORT_MEMBERS",
            details=f"Imported {added_count} students into Club ID {club_id}. Skipped {skipped_count} invalid/duplicate records."
        )
        db.session.add(log)
        db.session.commit()

        if added_count > 0:
            if skipped_count > 0:
                msg = f"{added_count} members imported successfully. {skipped_count} records were skipped due to validation errors."
            else:
                msg = f"{added_count} members imported successfully."
        else:
            msg = "No new members imported. All uploaded Roll Numbers already exist in this club or had validation errors."

        return jsonify({
            'message': msg,
            'added_count': added_count,
            'skipped_count': skipped_count,
            'total_rows': report['total_rows'],
            'valid_count': report['valid_count'],
            'duplicate_count': report['duplicate_count'],
            'invalid_count': report['invalid_count'],
            'results': report['rows']
        }), 200
    except Exception as e:
        return jsonify({'message': f'Failed to process file: {str(e)}'}), 400

# 6b. UPLOAD PROGRAM BANNER IMAGE
@club_bp.route('/events/upload-banner', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def upload_banner():
    if 'banner' not in request.files:
        return jsonify({'message': 'No banner file provided'}), 400

    file = request.files['banner']
    if file.filename == '':
        return jsonify({'message': 'No file selected'}), 400

    if not allowed_image(file.filename):
        return jsonify({'message': 'Only image files are allowed (png, jpg, jpeg, gif, webp)'}), 400

    # Generate unique filename
    ext = file.filename.rsplit('.', 1)[1].lower()
    unique_name = f"banner_{secrets.token_hex(10)}.{ext}"
    safe_name = secure_filename(unique_name)

    upload_folder = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'uploads', 'banners')
    os.makedirs(upload_folder, exist_ok=True)

    save_path = os.path.join(upload_folder, safe_name)
    file.save(save_path)

    # Return the accessible URL
    banner_url = f"/uploads/banners/{safe_name}"
    return jsonify({'banner_url': banner_url, 'message': 'Banner uploaded successfully'}), 200

# 6. GET EVENTS (STRICTLY SCOPED BY CLUB_ID FOR CLUB ADMIN)
@club_bp.route('/events', methods=['GET'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'])
def get_events():
    current_user = get_current_user()

    if current_user.role == 'CLUB_ADMIN':
        club_id = current_user.club_id
    else:
        club_id = request.args.get('club_id', type=int)

    query = Event.query
    if club_id:
        query = query.filter_by(club_id=club_id)

    events = query.order_by(Event.event_date.desc()).all()
    return jsonify([e.to_dict() for e in events]), 200

# 7. CREATE EVENT / PROGRAM — CLUB ADMIN RESPONSIBILITY (AUTO-BOUND TO LOGGED IN CLUB)
@club_bp.route('/events', methods=['POST'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def create_event():
    current_user = get_current_user()

    # Super Admin must NOT create programs (Rule #1)
    if current_user.role == 'SUPER_ADMIN':
        return jsonify({'message': 'Super Admin is not authorized to create programs. Program creation is exclusively a Club Admin responsibility.'}), 403

    # Automatically derive and enforce club_id from authenticated Club Admin
    club_id = current_user.club_id
    if not club_id:
        return jsonify({'message': 'Valid club_id is required'}), 400

    data = request.get_json() or {}
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    banner_url = data.get('banner_url', '').strip()
    event_date_str = data.get('event_date')
    start_time = data.get('start_time', '10:00 AM').strip()
    end_time = data.get('end_time', '01:00 PM').strip()
    event_time = f"{start_time} - {end_time}" if start_time and end_time else data.get('event_time', '10:00 AM - 01:00 PM').strip()
    venue = data.get('venue', 'BHC Auditorium').strip()
    number_of_days = data.get('number_of_days', 1)

    if not title or not event_date_str or not venue:
        return jsonify({'message': 'Program Name, Event Date, and Venue are required'}), 400

    try:
        ev_date = datetime.strptime(event_date_str, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({'message': 'Invalid event_date format. Use YYYY-MM-DD'}), 400

    event = Event(
        club_id=club_id, # Program strictly belongs to authenticated club
        title=title,
        description=description if description else f"Official program for {current_user.full_name} conducted at BHC campus.",
        banner_url=banner_url if banner_url else 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1000',
        event_date=ev_date,
        event_time=event_time,
        venue=venue,
        number_of_days=int(number_of_days) if int(number_of_days) >= 1 else 1,
        status='UPCOMING'
    )
    db.session.add(event)
    db.session.commit()

    log = ActivityLog(
        user_id=current_user.id,
        action="CREATE_PROGRAM",
        details=f"Program '{title}' created for Club ID {club_id} on {event_date_str}."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': 'Program created successfully', 'event': event.to_dict()}), 201

# 8. EDIT PROGRAM — STRICT 2-HOUR-BEFORE-START DEADLINE & CLUB ISOLATION
@club_bp.route('/events/<int:event_id>', methods=['PUT'])
@role_required(['SUPER_ADMIN', 'CLUB_ADMIN'])
def edit_club_event(event_id):
    event = Event.query.get(event_id)
    if not event:
        return jsonify({'message': 'Program record not found'}), 404

    # Strict backend club ownership check
    authorized, err_msg = enforce_club_access(event.club_id)
    if not authorized:
        return jsonify({'message': err_msg}), 403

    # BUSINESS RULE #2 & #3: PROGRAM EDIT DEADLINE = START TIME - 2 HOURS (ASIA/KOLKATA IST)
    now_ist = datetime.now(IST)
    ev_date = event.event_date if isinstance(event.event_date, date) else date.today()
    start_t = parse_event_start_time(event.event_time)
    start_dt = datetime.combine(ev_date, start_t, tzinfo=IST)
    edit_deadline_dt = start_dt - timedelta(hours=2)

    if now_ist >= edit_deadline_dt:
        return jsonify({
            'code': 'PROGRAM_EDIT_LOCKED',
            'message': 'Program editing is locked. Programs can only be edited until 2 hours before the start time.',
            'edit_deadline': edit_deadline_dt.strftime('%d-%m-%Y %I:%M %p'),
            'server_time': now_ist.strftime('%d-%m-%Y %I:%M %p')
        }), 403

    data = request.get_json() or {}
    if data.get('title'):
        event.title = data.get('title').strip()
    if data.get('description') is not None:
        event.description = data.get('description').strip()
    if data.get('banner_url'):
        event.banner_url = data.get('banner_url').strip()

    if data.get('event_date'):
        try:
            event.event_date = datetime.strptime(data.get('event_date'), '%Y-%m-%d').date()
        except ValueError:
            return jsonify({'message': 'Invalid event_date format. Use YYYY-MM-DD'}), 400

    if data.get('start_time') or data.get('end_time'):
        st = data.get('start_time', '10:00 AM')
        et = data.get('end_time', '01:00 PM')
        event.event_time = f"{st} - {et}"
    elif data.get('event_time'):
        event.event_time = data.get('event_time').strip()

    if data.get('venue'):
        event.venue = data.get('venue').strip()
    if data.get('number_of_days'):
        event.number_of_days = int(data.get('number_of_days'))

    if data.get('status'):
        event.status = data.get('status').strip()

    db.session.commit()

    current_user = get_current_user()
    log = ActivityLog(
        user_id=current_user.id,
        action="UPDATE_PROGRAM",
        details=f"Updated program '{event.title}' for Club ID {event.club_id}."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': f"Program '{event.title}' updated successfully.", 'event': event.to_dict()}), 200
