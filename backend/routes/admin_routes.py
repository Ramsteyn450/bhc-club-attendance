import csv
import io
import re
import secrets
import string
from datetime import datetime, date
import openpyxl
from flask import Blueprint, request, jsonify, send_file
from sqlalchemy import func
from models import db, User, Club, Student, Event, AttendanceSession, AttendanceRecord, ActivityLog, Notification
from utils.auth import get_current_user, role_required, validate_password_strength
from utils.mailer import is_email_provider_configured, send_email

admin_bp = Blueprint('admin', __name__, url_prefix='/api/admin')

ALLOWED_ROLES = {'SUPER_ADMIN', 'COORDINATOR', 'CLUB_ADMIN'}
EMAIL_RE = re.compile(r'^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$')
USER_CODE_RE = re.compile(r'^[A-Za-z0-9_\-]{3,40}$')


def _normalize_phone(raw_phone):
    """Validate phone string (10-15 digits after stripping formatting); return (ok, cleaned_or_err)."""
    cleaned = re.sub(r'[\s\-\(\)]', '', str(raw_phone or '').strip())
    if not cleaned:
        return False, "Phone number is required."
    digits = cleaned[1:] if cleaned.startswith('+') else cleaned
    if not digits.isdigit() or not (10 <= len(digits) <= 15):
        return False, "Phone number must contain 10 to 15 digits."
    return True, cleaned


def _generate_temp_password(length=12):
    """Generate a cryptographically random temporary password meeting complexity rules."""
    upper = secrets.choice(string.ascii_uppercase)
    lower = secrets.choice(string.ascii_lowercase)
    digit = secrets.choice(string.digits)
    special = secrets.choice('@#$!%*')
    pool = string.ascii_letters + string.digits + '@#$!%*'
    rest = [secrets.choice(pool) for _ in range(max(length - 4, 4))]
    chars = list(upper + lower + digit + special + ''.join(rest))
    secrets.SystemRandom().shuffle(chars)
    return ''.join(chars)


def _resolve_club(club_id=None, club_ref=None):
    """Resolve Club by numeric ID or club_code/name."""
    if club_id is not None and str(club_id).strip() != '':
        try:
            return Club.query.get(int(club_id))
        except (ValueError, TypeError):
            pass
    if club_ref is not None and str(club_ref).strip() != '':
        ref = str(club_ref).strip()
        if ref.isdigit():
            c = Club.query.get(int(ref))
            if c:
                return c
        return Club.query.filter(
            (func.lower(Club.club_code) == ref.lower()) | (func.lower(Club.name) == ref.lower())
        ).first()
    return None


def _validate_user_fields(data, existing_user=None):
    """Validate user fields for creation or update. Returns (ok, cleaned_dict_or_err, status_code)."""
    full_name = str(data.get('full_name', '')).strip()
    user_code = str(data.get('user_code', '')).strip().upper()
    email = str(data.get('email', '')).strip().lower()
    raw_phone = str(data.get('phone', '')).strip()
    role = str(data.get('role', existing_user.role if existing_user else 'CLUB_ADMIN')).strip().upper()
    raw_club_id = data.get('club_id')
    raw_club_ref = data.get('club_code')

    if not full_name or len(full_name) < 2:
        return False, "Full Name is required (minimum 2 characters).", 400
    if not user_code or not USER_CODE_RE.match(user_code):
        return False, "User ID must be 3-40 alphanumeric characters (letters, numbers, '-' or '_').", 400
    if not email or not EMAIL_RE.match(email):
        return False, "A valid email address is required.", 400

    ok_phone, phone_val = _normalize_phone(raw_phone)
    if not ok_phone:
        return False, phone_val, 400

    if role not in ALLOWED_ROLES:
        return False, f"Invalid role '{role}'. Allowed roles: SUPER_ADMIN, COORDINATOR, CLUB_ADMIN.", 400

    # Uniqueness checks (case-insensitive)
    email_q = User.query.filter(func.lower(User.email) == email)
    code_q = User.query.filter(func.lower(User.user_code) == user_code.lower())
    if existing_user:
        email_q = email_q.filter(User.id != existing_user.id)
        code_q = code_q.filter(User.id != existing_user.id)

    if email_q.first():
        return False, f"Email '{email}' is already registered to another account.", 409
    if code_q.first():
        return False, f"User ID '{user_code}' is already assigned to another account.", 409

    # Role & Club Assignment Rules
    assigned_club = None
    if role == 'CLUB_ADMIN':
        assigned_club = _resolve_club(raw_club_id, raw_club_ref)
        if not assigned_club:
            return False, "Club Admins must be assigned to a valid Club.", 400
    else:
        if raw_club_id not in (None, '', 0, '0') or (raw_club_ref and str(raw_club_ref).strip()):
            return False, f"{role.replace('_', ' ').title()} accounts cannot be restricted to a single club.", 400

    return True, {
        'full_name': full_name,
        'user_code': user_code,
        'email': email,
        'phone': phone_val,
        'role': role,
        'club_id': assigned_club.id if assigned_club else None,
        'club_name': assigned_club.name if assigned_club else None,
    }, 200


def _send_provisioning_email(user_obj, temp_password, subject_prefix="Account Provisioned"):
    """Best-effort notification/provisioning email when mailer is configured."""
    if not is_email_provider_configured():
        return False
    subject = f"BHC Club ERP — {subject_prefix} ({user_obj.user_code})"
    text_body = (
        f"Bishop Heber College — Club Attendance Management System\n\n"
        f"Hello {user_obj.full_name},\n"
        f"User ID: {user_obj.user_code}\n"
        f"Email: {user_obj.email}\n"
        f"Role: {user_obj.role}\n"
        f"Temporary Password: {temp_password}\n\n"
        f"You will be required to change this temporary password upon your next login."
    )
    html_body = (
        f"<div style='font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;'>"
        f"<h2 style='color:#0B192E;margin:0 0 8px;'>BHC Club Attendance ERP</h2>"
        f"<p style='color:#475569;font-size:14px;'>Hello <strong>{user_obj.full_name}</strong> ({user_obj.user_code}),</p>"
        f"<p style='color:#475569;font-size:14px;'>Your account ({user_obj.role}) has a temporary password issued:</p>"
        f"<div style='background:#f1f5f9;padding:14px;border-radius:8px;text-align:center;margin:14px 0;'>"
        f"<strong style='font-size:18px;letter-spacing:2px;color:#7C3AED;'>{temp_password}</strong>"
        f"</div>"
        f"<p style='color:#64748b;font-size:12px;'>Sign in with your Email or User ID and set a permanent password on your next login.</p>"
        f"</div>"
    )
    ok, _, _ = send_email(user_obj.email, subject, html_body, text_body)
    return ok

# 1. SUPER ADMIN OVERVIEW METRICS
@admin_bp.route('/overview', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def get_overview():
    total_clubs = Club.query.count()
    total_users = User.query.count()
    total_coordinators = User.query.filter_by(role='COORDINATOR').count()
    total_students = Student.query.count()
    active_students = Student.query.filter_by(status='ACTIVE').count()
    total_events = Event.query.count()
    total_sessions = AttendanceSession.query.count()
    locked_sessions = AttendanceSession.query.filter_by(state='LOCKED').count()

    total_records = AttendanceRecord.query.count()
    present_records = AttendanceRecord.query.filter_by(status='PRESENT').count()
    overall_attendance_pct = round((present_records / total_records * 100), 1) if total_records > 0 else 0.0

    return jsonify({
        'total_clubs': total_clubs,
        'total_users': total_users,
        'total_coordinators': total_coordinators,
        'total_students': total_students,
        'active_students': active_students,
        'total_events': total_events,
        'total_sessions': total_sessions,
        'locked_sessions': locked_sessions,
        'overall_attendance_pct': overall_attendance_pct
    }), 200

# 2. GET & CREATE CLUBS (32 CLUBS)
@admin_bp.route('/clubs', methods=['GET', 'POST'])
@role_required(['SUPER_ADMIN'])
def handle_clubs():
    if request.method == 'GET':
        clubs = Club.query.order_by(Club.id.asc()).all()
        return jsonify([c.to_dict() for c in clubs]), 200

    data = request.get_json() or {}
    name = data.get('name', '').strip()
    category = data.get('category', 'Extension Activities').strip()

    if not name:
        return jsonify({'message': 'Club name is required'}), 400

    club_count = Club.query.count() + 1
    club_code = f"CLUB-{club_count:02d}"

    club = Club(
        club_code=club_code,
        name=name,
        category=category,
        description=data.get('description', f'Official extension club {name} at Bishop Heber College.'),
        logo_url=f"/assets/clubs/club_{club_count:02d}.png"
    )
    db.session.add(club)
    db.session.commit()
    return jsonify({'message': 'Club created successfully', 'club': club.to_dict()}), 201

# 3. GET & CREATE USERS (SEARCH, FILTER, VALIDATED PROVISIONING)
@admin_bp.route('/users', methods=['GET', 'POST'])
@role_required(['SUPER_ADMIN'])
def handle_users():
    if request.method == 'GET':
        role_filter = (request.args.get('role') or '').strip().upper()
        club_filter = request.args.get('club_id', type=int)
        state_filter = (request.args.get('account_state') or '').strip().upper()
        search_q = (request.args.get('search') or '').strip().lower()

        query = User.query
        if role_filter:
            query = query.filter_by(role=role_filter)
        if club_filter:
            query = query.filter_by(club_id=club_filter)
        if state_filter in ('ACTIVE', 'DEACTIVATED'):
            query = query.filter_by(account_state=state_filter)

        users = query.order_by(User.id.asc()).all()
        if search_q:
            users = [
                u for u in users
                if search_q in (u.full_name or '').lower()
                or search_q in (u.email or '').lower()
                or search_q in (u.user_code or '').lower()
                or search_q in f"#{u.id}"
            ]
        return jsonify([u.to_dict() for u in users]), 200

    current_user = get_current_user()
    data = request.get_json() or {}
    ok, cleaned_or_err, code = _validate_user_fields(data)
    if not ok:
        return jsonify({'message': cleaned_or_err}), code

    auto_generate = bool(data.get('auto_generate_password', False))
    send_invite = bool(data.get('send_invite', False))
    require_change = bool(data.get('must_change_password', True))

    if auto_generate:
        raw_password = _generate_temp_password()
        require_change = True
    else:
        raw_password = str(data.get('password', '')).strip()
        confirm_password = str(data.get('confirm_password', raw_password)).strip()
        if raw_password != confirm_password:
            return jsonify({'message': 'Initial password and confirmation password do not match.'}), 400
        ok_pwd, pwd_err = validate_password_strength(raw_password)
        if not ok_pwd:
            return jsonify({'message': pwd_err}), 400

    user = User(
        user_code=cleaned_or_err['user_code'],
        full_name=cleaned_or_err['full_name'],
        email=cleaned_or_err['email'],
        phone=cleaned_or_err['phone'],
        role=cleaned_or_err['role'],
        club_id=cleaned_or_err['club_id'],
        is_active=True,
        account_state='ACTIVE',
        must_change_password=require_change,
        token_version=0
    )
    user.set_password(raw_password)
    db.session.add(user)
    db.session.flush()

    club_desc = cleaned_or_err['club_name'] or 'N/A'
    log = ActivityLog(
        user_id=current_user.id,
        action="USER_ACCOUNT_CREATED",
        details=(
            f"Super Admin ({current_user.email}) created account ID #{user.id} [{user.user_code}] "
            f"({user.full_name}, {user.email}) with role {user.role}, Club: {club_desc}."
        )
    )
    db.session.add(log)
    db.session.commit()

    email_sent = _send_provisioning_email(user, raw_password, subject_prefix="Account Created") if send_invite else False

    resp = {
        'message': f"User account '{user.full_name}' ({user.user_code}) created successfully.",
        'user': user.to_dict(),
        'email_sent': email_sent
    }
    if auto_generate:
        resp['temporary_password'] = raw_password
    return jsonify(resp), 201


# 3b. VIEW SINGLE USER ACCOUNT DETAILS
@admin_bp.route('/users/<int:user_id>', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def get_user_detail(user_id):
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'User account not found'}), 404
    return jsonify({'user': user.to_dict()}), 200


# 4. EDIT USER ACCOUNT (SUPER ADMIN)
@admin_bp.route('/users/<int:user_id>', methods=['PUT'])
@role_required(['SUPER_ADMIN'])
def update_user(user_id):
    current_user = get_current_user()
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'User account not found'}), 404

    data = request.get_json() or {}
    # Allow omitted role to keep existing role; disallow self-demotion from SUPER_ADMIN
    if 'role' not in data or not str(data.get('role') or '').strip():
        data['role'] = user.role
    if user.id == current_user.id and str(data.get('role')).strip().upper() != 'SUPER_ADMIN':
        return jsonify({'message': 'You cannot demote your own Super Admin role.'}), 400

    ok, cleaned_or_err, code = _validate_user_fields(data, existing_user=user)
    if not ok:
        return jsonify({'message': cleaned_or_err}), code

    old_code = user.user_code
    old_name = user.full_name
    old_email = user.email
    old_phone = user.phone
    old_role = user.role
    old_club_id = user.club_id
    old_club_name = user.club.name if user.club else 'None'

    user.full_name = cleaned_or_err['full_name']
    user.user_code = cleaned_or_err['user_code']
    user.email = cleaned_or_err['email']
    user.phone = cleaned_or_err['phone']
    user.role = cleaned_or_err['role']
    user.club_id = cleaned_or_err['club_id']
    user.updated_at = datetime.utcnow()

    role_changed = (old_role != user.role)
    club_changed = (old_club_id != user.club_id)
    identity_changed = (old_email != user.email or old_code != user.user_code)

    if role_changed or club_changed or identity_changed:
        user.token_version = (user.token_version or 0) + 1

    db.session.add(ActivityLog(
        user_id=current_user.id,
        action="USER_ACCOUNT_UPDATED",
        details=(
            f"Super Admin ({current_user.email}) updated ID #{user.id} [{user.user_code}]: "
            f"Name '{old_name}' -> '{user.full_name}', Email '{old_email}' -> '{user.email}', "
            f"User ID '{old_code}' -> '{user.user_code}', Phone '{old_phone}' -> '{user.phone}'."
        )
    ))

    if role_changed:
        db.session.add(ActivityLog(
            user_id=current_user.id,
            action="USER_ROLE_CHANGED",
            details=f"Super Admin ({current_user.email}) changed role for {user.email} (ID #{user.id}): {old_role} -> {user.role}."
        ))

    if club_changed:
        new_club_name = cleaned_or_err['club_name'] or 'None'
        db.session.add(ActivityLog(
            user_id=current_user.id,
            action="CLUB_ASSIGNMENT_CHANGED",
            details=f"Super Admin ({current_user.email}) changed club assignment for {user.email} (ID #{user.id}): {old_club_name} -> {new_club_name}."
        ))

    db.session.commit()
    return jsonify({'message': 'User account updated successfully.', 'user': user.to_dict()}), 200


# 4b. TRANSFER CLUB ADMIN TO ANOTHER CLUB
@admin_bp.route('/users/<int:user_id>/transfer-club', methods=['POST'])
@role_required(['SUPER_ADMIN'])
def transfer_club_admin(user_id):
    current_user = get_current_user()
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'User account not found'}), 404
    if user.role != 'CLUB_ADMIN':
        return jsonify({'message': 'Only Club Admin accounts can be transferred between clubs.'}), 400

    data = request.get_json() or {}
    new_club = _resolve_club(data.get('new_club_id'), data.get('new_club_code'))
    if not new_club:
        return jsonify({'message': 'Target club not found. Select a valid club.'}), 400
    if user.club_id == new_club.id:
        return jsonify({'message': f'User is already assigned to {new_club.name}.'}), 400

    old_club_name = user.club.name if user.club else 'Unassigned'
    user.club_id = new_club.id
    user.updated_at = datetime.utcnow()
    user.token_version = (user.token_version or 0) + 1

    db.session.add(ActivityLog(
        user_id=current_user.id,
        action="CLUB_ASSIGNMENT_CHANGED",
        details=(
            f"Super Admin ({current_user.email}) transferred Club Admin {user.full_name} ({user.email}, ID #{user.id}) "
            f"from {old_club_name} to {new_club.name} ({new_club.club_code})."
        )
    ))
    db.session.commit()
    return jsonify({
        'message': f"Transferred {user.full_name} from {old_club_name} to {new_club.name}.",
        'user': user.to_dict()
    }), 200


# 4c. ACTIVATE / DEACTIVATE USER ACCOUNT (PRESERVES ALL HISTORICAL DATA)
@admin_bp.route('/users/<int:user_id>/status', methods=['POST'])
@role_required(['SUPER_ADMIN'])
def set_user_account_status(user_id):
    current_user = get_current_user()
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'User account not found'}), 404

    data = request.get_json() or {}
    desired_state = str(data.get('account_state', '')).strip().upper()
    if desired_state not in ('ACTIVE', 'DEACTIVATED'):
        desired_state = 'DEACTIVATED' if user.is_active else 'ACTIVE'

    if user.id == current_user.id and desired_state == 'DEACTIVATED':
        return jsonify({'message': 'You cannot deactivate your own active Super Admin account.'}), 400

    is_activating = (desired_state == 'ACTIVE')
    user.is_active = is_activating
    user.account_state = desired_state
    user.updated_at = datetime.utcnow()

    if not is_activating:
        # Revoke any active JWT sessions immediately
        user.token_version = (user.token_version or 0) + 1

    action_name = "ACCOUNT_ACTIVATED" if is_activating else "ACCOUNT_DEACTIVATED"
    db.session.add(ActivityLog(
        user_id=current_user.id,
        action=action_name,
        details=(
            f"Super Admin ({current_user.email}) set account state for {user.full_name} "
            f"({user.email}, ID #{user.id}) to {desired_state}."
        )
    ))
    db.session.commit()

    return jsonify({
        'message': f"Account {user.email} is now {desired_state}.",
        'user': user.to_dict()
    }), 200


# 5. SECURE PASSWORD RESET BY SUPER ADMIN (FORCE CHANGE ON NEXT LOGIN + SESSION REVOCATION)
@admin_bp.route('/users/<int:user_id>/reset-password', methods=['POST'])
@role_required(['SUPER_ADMIN'])
def reset_password(user_id):
    current_user = get_current_user()
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'User not found'}), 404

    data = request.get_json() or {}
    mode = str(data.get('mode', 'manual')).strip().lower()
    send_email_flag = bool(data.get('send_email', False))

    if mode == 'auto':
        temp_pass = _generate_temp_password()
    else:
        temp_pass = str(data.get('new_password', '')).strip()
        confirm_pass = str(data.get('confirm_password', temp_pass)).strip()
        if temp_pass != confirm_pass:
            return jsonify({'message': 'Temporary password and confirmation do not match.'}), 400
        ok_pwd, pwd_err = validate_password_strength(temp_pass)
        if not ok_pwd:
            return jsonify({'message': pwd_err}), 400

    user.set_password(temp_pass)
    user.must_change_password = True
    user.token_version = (user.token_version or 0) + 1
    user.updated_at = datetime.utcnow()

    db.session.add(ActivityLog(
        user_id=current_user.id if current_user else user.id,
        action="PASSWORD_RESET_INITIATED",
        details=f"Super Admin ({current_user.email if current_user else 'System'}) initiated secure password reset for {user.email} (ID #{user.id}); active sessions revoked and password change required on next login."
    ))
    db.session.commit()

    email_sent = _send_provisioning_email(user, temp_pass, subject_prefix="Password Reset") if send_email_flag else False

    resp = {
        'message': f"Password reset initiated for {user.email}. Existing sessions revoked and password change required at next login.",
        'email_sent': email_sent,
        'user': user.to_dict()
    }
    if mode == 'auto':
        resp['temporary_password'] = temp_pass
    return jsonify(resp), 200


# 5b. USER ACCOUNT ACTIVITY HISTORY (PERFORMED BY OR TARGETING THIS USER)
@admin_bp.route('/users/<int:user_id>/activity', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def get_user_activity_history(user_id):
    user = User.query.get(user_id)
    if not user:
        return jsonify({'message': 'User account not found'}), 404

    id_token = f"ID #{user.id}"
    logs = ActivityLog.query.filter(
        (ActivityLog.user_id == user.id)
        | (ActivityLog.details.contains(id_token))
        | (ActivityLog.details.contains(user.email))
    ).order_by(ActivityLog.timestamp.desc()).limit(100).all()

    return jsonify({
        'user': user.to_dict(),
        'logs': [l.to_dict() for l in logs]
    }), 200


# 5c. BULK USER EXCEL IMPORT — TEMPLATE, PREVIEW & CONFIRM
@admin_bp.route('/users/import-template', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def download_user_import_template():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Users Import Template"
    ws.append(["User ID", "Full Name", "Email", "Phone Number", "Role", "Assigned Club Code"])
    ws.append(["CLUB-33-ADM", "Dr. P. Murugan", "club33.admin@bhc.edu.in", "9842400133", "CLUB_ADMIN", "CLUB-01"])
    ws.append(["COORD-05", "Dr. R. Kavitha", "coordinator05@bhc.edu.in", "9842400134", "COORDINATOR", ""])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return send_file(
        buf,
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name='BHC_Users_Import_Template.xlsx'
    )


def _extract_raw_import_rows(file_storage):
    filename = (file_storage.filename or '').lower()
    raw_bytes = file_storage.read()
    rows = []

    if filename.endswith('.csv'):
        text_stream = io.StringIO(raw_bytes.decode('utf-8-sig', errors='replace'))
        reader = csv.reader(text_stream)
        all_rows = [r for r in reader if any(str(c or '').strip() for c in r)]
    elif filename.endswith('.xlsx') or filename.endswith('.xlsm'):
        wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True)
        ws = wb.active
        all_rows = [
            [cell if cell is not None else '' for cell in row]
            for row in ws.iter_rows(values_only=True)
            if any(str(c or '').strip() for c in row)
        ]
    else:
        return None, "Unsupported file format. Please upload an .xlsx or .csv file."

    if len(all_rows) < 2:
        return None, "The uploaded file must include a header row and at least one user row."

    headers = [str(h or '').strip().lower() for h in all_rows[0]]

    def find_col(candidates):
        for cand in candidates:
            for idx, h in enumerate(headers):
                if cand in h:
                    return idx
        return None

    col_uid = find_col(['user id', 'user_id', 'user_code', 'userid', 'code'])
    col_name = find_col(['full name', 'name'])
    col_email = find_col(['email'])
    col_phone = find_col(['phone', 'mobile', 'contact'])
    col_role = find_col(['role'])
    col_club = find_col(['club', 'assigned club'])

    for row_num, row_vals in enumerate(all_rows[1:], start=2):
        def cell_at(idx):
            if idx is None or idx >= len(row_vals):
                return ''
            val = row_vals[idx]
            if isinstance(val, float) and val.is_integer():
                return str(int(val))
            return str(val or '').strip()

        rows.append({
            'row_number': row_num,
            'user_code': cell_at(col_uid).upper(),
            'full_name': cell_at(col_name),
            'email': cell_at(col_email).lower(),
            'phone': cell_at(col_phone),
            'role': cell_at(col_role).upper().replace(' ', '_'),
            'club_ref': cell_at(col_club),
        })

    return rows, None


def _validate_import_rows(parsed_rows):
    existing_emails = {u.email.lower(): u.id for u in User.query.all() if u.email}
    existing_codes = {u.user_code.lower(): u.id for u in User.query.all() if u.user_code}
    seen_emails = set()
    seen_codes = set()

    validated = []
    valid_count = 0
    invalid_count = 0
    duplicate_count = 0

    for item in parsed_rows:
        errors = []
        is_duplicate = False

        uid = item['user_code']
        name = item['full_name']
        email = item['email']
        phone = item['phone']
        role = item['role']
        club_ref = '' if str(item['club_ref'] or '').strip().upper() in ('', 'N/A', 'NONE', '-') else str(item['club_ref']).strip()

        if not name or len(name) < 2:
            errors.append("Missing or invalid Full Name")
        if not uid or not USER_CODE_RE.match(uid):
            errors.append("Missing or invalid User ID")
        if not email or not EMAIL_RE.match(email):
            errors.append("Invalid Email address")

        ok_phone, cleaned_phone = _normalize_phone(phone)
        if not ok_phone:
            errors.append(cleaned_phone)

        if role not in ALLOWED_ROLES:
            errors.append(f"Invalid Role '{role}' (use CLUB_ADMIN, COORDINATOR, or SUPER_ADMIN)")

        resolved_club = None
        if role == 'CLUB_ADMIN':
            resolved_club = _resolve_club(None, club_ref)
            if not resolved_club:
                errors.append("Missing or invalid Assigned Club for CLUB_ADMIN")
        elif role in ('COORDINATOR', 'SUPER_ADMIN') and club_ref:
            errors.append(f"{role} cannot have a club-specific assignment")

        if email:
            if email in existing_emails:
                is_duplicate = True
                errors.append(f"Email '{email}' already exists in database")
            elif email in seen_emails:
                is_duplicate = True
                errors.append(f"Duplicate Email '{email}' in uploaded file")
            seen_emails.add(email)

        if uid:
            if uid.lower() in existing_codes:
                is_duplicate = True
                errors.append(f"User ID '{uid}' already exists in database")
            elif uid.lower() in seen_codes:
                is_duplicate = True
                errors.append(f"Duplicate User ID '{uid}' in uploaded file")
            seen_codes.add(uid.lower())

        if errors:
            if is_duplicate:
                status = 'DUPLICATE'
                duplicate_count += 1
            else:
                status = 'INVALID'
                invalid_count += 1
        else:
            status = 'VALID'
            valid_count += 1

        validated.append({
            'row_number': item['row_number'],
            'user_code': uid,
            'full_name': name,
            'email': email,
            'phone': cleaned_phone if ok_phone else phone,
            'role': role,
            'club_id': resolved_club.id if resolved_club else None,
            'club_name': resolved_club.name if resolved_club else (club_ref or 'N/A'),
            'status': status,
            'errors': errors,
        })

    return {
        'summary': {
            'total_rows': len(parsed_rows),
            'valid_rows': valid_count,
            'invalid_rows': invalid_count,
            'duplicate_rows': duplicate_count,
        },
        'rows': validated,
    }


@admin_bp.route('/users/import-preview', methods=['POST'])
@role_required(['SUPER_ADMIN'])
def preview_bulk_user_import():
    if 'file' not in request.files:
        return jsonify({'message': 'No Excel or CSV file uploaded.'}), 400
    f = request.files['file']
    parsed_rows, parse_err = _extract_raw_import_rows(f)
    if parse_err:
        return jsonify({'message': parse_err}), 400

    result = _validate_import_rows(parsed_rows)
    return jsonify(result), 200


@admin_bp.route('/users/import-confirm', methods=['POST'])
@role_required(['SUPER_ADMIN'])
def confirm_bulk_user_import():
    current_user = get_current_user()
    data = request.get_json() or {}
    candidate_rows = data.get('rows', [])
    if not isinstance(candidate_rows, list) or len(candidate_rows) == 0:
        return jsonify({'message': 'No rows supplied for import.'}), 400

    normalized = []
    for idx, r in enumerate(candidate_rows):
        raw_cid = r.get('club_id')
        raw_cname = str(r.get('club_code') or r.get('club_name') or '').strip()
        if raw_cid not in (None, '', 'None'):
            club_ref_val = str(raw_cid).strip()
        elif raw_cname.upper() in ('', 'N/A', 'NONE', '-'):
            club_ref_val = ''
        else:
            club_ref_val = raw_cname
        normalized.append({
            'row_number': idx + 1,
            'user_code': str(r.get('user_code', '')).strip().upper(),
            'full_name': str(r.get('full_name', '')).strip(),
            'email': str(r.get('email', '')).strip().lower(),
            'phone': str(r.get('phone', '')).strip(),
            'role': str(r.get('role', '')).strip().upper(),
            'club_ref': club_ref_val,
        })

    revalidated = _validate_import_rows(normalized)
    created_accounts = []

    for row in revalidated['rows']:
        if row['status'] != 'VALID':
            continue
        temp_pwd = _generate_temp_password()
        new_user = User(
            user_code=row['user_code'],
            full_name=row['full_name'],
            email=row['email'],
            phone=row['phone'],
            role=row['role'],
            club_id=row['club_id'],
            is_active=True,
            account_state='ACTIVE',
            must_change_password=True,
            token_version=0
        )
        new_user.set_password(temp_pwd)
        db.session.add(new_user)
        db.session.flush()
        created_accounts.append({
            'id': new_user.id,
            'user_code': new_user.user_code,
            'full_name': new_user.full_name,
            'email': new_user.email,
            'role': new_user.role,
            'club_name': row['club_name'],
            'temporary_password': temp_pwd
        })

    if created_accounts:
        db.session.add(ActivityLog(
            user_id=current_user.id,
            action="BULK_USER_IMPORT",
            details=(
                f"Super Admin ({current_user.email}) bulk imported {len(created_accounts)} user accounts "
                f"(temporary passwords generated with mandatory change on first login)."
            )
        ))
    db.session.commit()

    return jsonify({
        'message': f"Imported {len(created_accounts)} valid user accounts successfully.",
        'created_count': len(created_accounts),
        'skipped_count': len(revalidated['rows']) - len(created_accounts),
        'created_accounts': created_accounts
    }), 201

# 6. SYSTEM REPORTS (LIVE DATABASE AGGREGATIONS)
@admin_bp.route('/system-reports', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def get_system_reports():
    clubs = Club.query.order_by(Club.id.asc()).all()
    events = Event.query.order_by(Event.event_date.desc()).all()
    students = Student.query.all()
    records = AttendanceRecord.query.all()
    
    total_clubs = len(clubs)
    total_events = len(events)
    total_students = len(students)
    total_records = len(records)
    total_present = len([r for r in records if r.status == 'PRESENT'])
    total_absent = len([r for r in records if r.status == 'ABSENT'])
    overall_pct = round((total_present / total_records * 100), 1) if total_records > 0 else 0.0

    # 1. Overview
    overview = {
        'total_clubs': total_clubs,
        'total_programs': total_events,
        'total_students': total_students,
        'total_attendance_records': total_records,
        'total_present': total_present,
        'total_absent': total_absent,
        'overall_attendance_percentage': overall_pct
    }

    # 2. Club-wise reports (All 32 clubs)
    club_reports = []
    for c in clubs:
        c_students = [s for s in students if s.club_id == c.id]
        c_events = [e for e in events if e.club_id == c.id]
        c_records = AttendanceRecord.query.join(AttendanceSession).join(Event).filter(Event.club_id == c.id).all()
        c_present = len([r for r in c_records if r.status == 'PRESENT'])
        c_absent = len([r for r in c_records if r.status == 'ABSENT'])
        c_pct = round((c_present / len(c_records) * 100), 1) if c_records else 0.0

        admin_user = User.query.filter_by(club_id=c.id, role='CLUB_ADMIN').first()
        club_reports.append({
            'club_id': c.id,
            'club_code': c.club_code,
            'club_name': c.name,
            'category': c.category,
            'admin_name': admin_user.full_name if admin_user else f"Staff In-Charge ({c.name})",
            'admin_email': admin_user.email if admin_user else None,
            'total_members': len(c_students),
            'total_programs': len(c_events),
            'total_records': len(c_records),
            'total_present': c_present,
            'total_absent': c_absent,
            'attendance_percentage': c_pct
        })

    # 3. Program-wise reports
    program_reports = []
    for ev in events:
        session = AttendanceSession.query.filter_by(event_id=ev.id).first()
        ev_records = AttendanceRecord.query.filter_by(session_id=session.id).all() if session else []
        ev_present = len([r for r in ev_records if r.status == 'PRESENT'])
        ev_absent = len([r for r in ev_records if r.status == 'ABSENT'])
        ev_pct = round((ev_present / len(ev_records) * 100), 1) if ev_records else 0.0

        program_reports.append({
            'id': ev.id,
            'title': ev.title,
            'club_id': ev.club_id,
            'club_name': ev.club.name if ev.club else f"Club {ev.club_id}",
            'event_date': ev.event_date.strftime('%Y-%m-%d') if hasattr(ev.event_date, 'strftime') else str(ev.event_date),
            'venue': ev.venue,
            'event_time': ev.event_time,
            'number_of_days': ev.number_of_days,
            'status': session.state if session else ev.status,
            'total_students': len(ev_records) if ev_records else len(ev.club.students) if ev.club else 30,
            'present_count': ev_present,
            'absent_count': ev_absent,
            'attendance_percentage': ev_pct
        })

    # 4. Department-wise reports
    dept_map = {}
    for st in students:
        d = st.department or 'General'
        if d not in dept_map:
            dept_map[d] = {'department': d, 'students': 0, 'student_ids': []}
        dept_map[d]['students'] += 1
        dept_map[d]['student_ids'].append(st.id)

    dept_reports = []
    for d, val in dept_map.items():
        d_records = AttendanceRecord.query.filter(AttendanceRecord.student_id.in_(val['student_ids'])).all() if val['student_ids'] else []
        d_present = len([r for r in d_records if r.status == 'PRESENT'])
        d_absent = len([r for r in d_records if r.status == 'ABSENT'])
        d_pct = round((d_present / len(d_records) * 100), 1) if d_records else 0.0

        dept_reports.append({
            'department': d,
            'total_students': val['students'],
            'total_records': len(d_records),
            'present_count': d_present,
            'absent_count': d_absent,
            'attendance_percentage': d_pct
        })
    dept_reports.sort(key=lambda x: x['total_students'], reverse=True)

    # 5. Monthly trend reports
    months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    monthly_reports = []
    for m_idx, m_name in enumerate(months, 1):
        m_events = [e for e in events if hasattr(e.event_date, 'month') and e.event_date.month == m_idx]
        m_event_ids = [e.id for e in m_events]
        m_sessions = AttendanceSession.query.filter(AttendanceSession.event_id.in_(m_event_ids)).all() if m_event_ids else []
        m_session_ids = [s.id for s in m_sessions]
        m_records = AttendanceRecord.query.filter(AttendanceRecord.session_id.in_(m_session_ids)).all() if m_session_ids else []
        m_present = len([r for r in m_records if r.status == 'PRESENT'])
        m_absent = len([r for r in m_records if r.status == 'ABSENT'])
        m_pct = round((m_present / len(m_records) * 100), 1) if m_records else 0.0

        if len(m_events) > 0 or len(m_records) > 0 or m_idx <= 9:
            monthly_reports.append({
                'month': f"{m_name} 2026",
                'month_num': m_idx,
                'total_programs': len(m_events),
                'total_records': len(m_records),
                'present_count': m_present,
                'absent_count': m_absent,
                'attendance_percentage': m_pct
            })

    return jsonify({
        'overview': overview,
        'clubs_report': club_reports,
        'programs_report': program_reports,
        'departments_report': dept_reports,
        'monthly_report': monthly_reports
    }), 200

# 5. COORDINATORS ROSTER & PERFORMANCE
@admin_bp.route('/coordinators', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def get_coordinators_roster():
    coords = User.query.filter_by(role='COORDINATOR').all()
    res = []
    for c in coords:
        d = c.to_dict()
        d['clubs_supervised'] = 32
        d['pending_reviews'] = 0
        d['approved_reports'] = 64
        res.append(d)
    return jsonify(res), 200

# 6. GLOBAL STUDENTS DIRECTORY (960 DEMO MEMBERS SEARCH)
@admin_bp.route('/students', methods=['GET'])
@role_required(['SUPER_ADMIN', 'COORDINATOR'])
def global_students_directory():
    search = request.args.get('search', '').strip()
    club_filter = request.args.get('club_id', type=int)

    query = Student.query
    if club_filter:
        query = query.filter_by(club_id=club_filter)
    if search:
        query = query.filter(
            (Student.student_name.ilike(f'%{search}%')) |
            (Student.roll_number.ilike(f'%{search}%')) |
            (Student.department.ilike(f'%{search}%'))
        )

    students = query.order_by(Student.roll_number.asc()).all()
    return jsonify([s.to_dict() for s in students]), 200

# 7. ACTIVITY AUDIT LOGS (REQUIREMENT PART 4: AUDIT LOGS & SEARCH/FILTER)
@admin_bp.route('/audit-logs', methods=['GET'])
@role_required(['SUPER_ADMIN'])
def get_audit_logs():
    page = request.args.get('page', 1, type=int)
    role_filter = request.args.get('role')
    action_filter = request.args.get('action')
    search = request.args.get('search', '').strip()

    query = ActivityLog.query
    if search:
        query = query.filter(ActivityLog.details.ilike(f'%{search}%') | ActivityLog.action.ilike(f'%{search}%'))

    if action_filter:
        query = query.filter_by(action=action_filter)

    logs_pagination = query.order_by(ActivityLog.timestamp.desc()).paginate(page=page, per_page=50, error_out=False)
    return jsonify({
        'logs': [l.to_dict() for l in logs_pagination.items],
        'total': logs_pagination.total,
        'page': page,
        'pages': logs_pagination.pages
    }), 200

