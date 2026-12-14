from datetime import datetime, date, time, timedelta
import bcrypt
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
import zoneinfo

try:
    IST = zoneinfo.ZoneInfo("Asia/Kolkata")
except Exception:
    import pytz
    IST = pytz.timezone("Asia/Kolkata")

def parse_event_start_time(event_time_str):
    if not event_time_str:
        return time(10, 0)
    raw = event_time_str.split('-')[0].strip()
    for fmt in ["%I:%M %p", "%I:%M%p", "%H:%M", "%I %p"]:
        try:
            return datetime.strptime(raw, fmt).time()
        except ValueError:
            pass
    return time(10, 0)

db = SQLAlchemy()

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    user_code = db.Column(db.String(50), unique=True, nullable=True, index=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(25), nullable=True)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(30), nullable=False) # 'SUPER_ADMIN', 'CLUB_ADMIN', 'COORDINATOR'
    club_id = db.Column(db.Integer, db.ForeignKey('clubs.id'), nullable=True) # Nullable for Super Admin & Coordinators
    is_active = db.Column(db.Boolean, default=True)
    account_state = db.Column(db.String(20), nullable=False, default='ACTIVE') # 'ACTIVE' or 'DEACTIVATED'
    must_change_password = db.Column(db.Boolean, nullable=False, default=False)
    token_version = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    password_changed_at = db.Column(db.DateTime, nullable=True)
    last_login_at = db.Column(db.DateTime, nullable=True)

    # Relationships
    club = db.relationship('Club', backref='club_admins', foreign_keys=[club_id])
    logs = db.relationship('ActivityLog', backref='user', lazy=True)

    def set_password(self, password):
        salt = bcrypt.gensalt(rounds=12)
        self.password_hash = bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')
        self.password_changed_at = datetime.utcnow()

    def check_password(self, password):
        if not self.password_hash or not password:
            return False
        if self.password_hash.startswith(('$2a$', '$2b$', '$2y$')):
            return bcrypt.checkpw(password.encode('utf-8'), self.password_hash.encode('utf-8'))
        # Backward compatibility for pre-existing scrypt/pbkdf2 hashes; transparently upgrades to bcrypt
        if check_password_hash(self.password_hash, password):
            self.set_password(password)
            return True
        return False

    def to_dict(self):
        state = self.account_state or ('ACTIVE' if self.is_active else 'DEACTIVATED')
        return {
            'id': self.id,
            'user_code': self.user_code or f"USR-{self.id:03d}",
            'full_name': self.full_name,
            'email': self.email,
            'phone': self.phone,
            'role': self.role,
            'club_id': self.club_id,
            'club_name': self.club.name if self.club else None,
            'club_code': self.club.club_code if self.club else None,
            'is_active': bool(self.is_active and state == 'ACTIVE'),
            'account_state': state,
            'must_change_password': bool(self.must_change_password),
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'updated_at': self.updated_at.strftime('%Y-%m-%d %H:%M:%S') if self.updated_at else None,
            'password_changed_at': self.password_changed_at.strftime('%Y-%m-%d %H:%M:%S') if self.password_changed_at else None,
            'last_login_at': self.last_login_at.strftime('%Y-%m-%d %H:%M:%S') if self.last_login_at else None
        }

class Club(db.Model):
    __tablename__ = 'clubs'
    
    id = db.Column(db.Integer, primary_key=True)
    club_code = db.Column(db.String(30), unique=True, nullable=False)
    name = db.Column(db.String(150), nullable=False) # e.g. Club 01
    category = db.Column(db.String(50), nullable=False, default='Extension Activities')
    description = db.Column(db.Text, nullable=True)
    logo_url = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    students = db.relationship('Student', backref='club', lazy=True, cascade="all, delete-orphan")
    events = db.relationship('Event', backref='club', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        admin_user = User.query.filter_by(club_id=self.id, role='CLUB_ADMIN').first()
        active_students = [s for s in self.students if s.status == 'ACTIVE']
        return {
            'id': self.id,
            'club_code': self.club_code,
            'name': self.name,
            'category': self.category,
            'description': self.description,
            'logo_url': self.logo_url,
            'club_admin': admin_user.to_dict() if admin_user else None,
            'member_count': len(self.students),
            'active_member_count': len(active_students),
            'event_count': len(self.events),
            'created_at': self.created_at.strftime('%Y-%m-%d') if self.created_at else None
        }

class Student(db.Model):
    __tablename__ = 'students'
    
    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubs.id'), nullable=False)
    roll_number = db.Column(db.String(30), nullable=False, index=True)
    student_name = db.Column(db.String(120), nullable=False)
    department = db.Column(db.String(100), nullable=False)
    shift = db.Column(db.String(20), nullable=False, default='Shift I') # 'Shift I', 'Shift II'
    year = db.Column(db.String(20), nullable=False, default='II Year') # 'I Year', 'II Year', 'III Year', 'PG'
    email = db.Column(db.String(120), nullable=True)
    phone = db.Column(db.String(20), nullable=True)
    status = db.Column(db.String(20), default='ACTIVE') # REQUIREMENT 12: 'ACTIVE' or 'INACTIVE'
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    __table_args__ = (db.UniqueConstraint('club_id', 'roll_number', name='uq_club_student_roll_number'),)

    attendance_records = db.relationship('AttendanceRecord', backref='student', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        total_records = len(self.attendance_records)
        present_count = len([r for r in self.attendance_records if r.status == 'PRESENT'])
        absent_count = len([r for r in self.attendance_records if r.status == 'ABSENT'])
        pct = (present_count / total_records * 100) if total_records > 0 else 0.0

        last_record = sorted(self.attendance_records, key=lambda r: r.marked_at, reverse=True)[0] if self.attendance_records else None

        return {
            'id': self.id,
            'club_id': self.club_id,
            'club_name': self.club.name if self.club else '',
            'roll_number': self.roll_number,
            'student_name': self.student_name,
            'department': self.department,
            'shift': self.shift,
            'year': self.year,
            'email': self.email,
            'phone': self.phone,
            'status': self.status,
            'total_programs': total_records,
            'attended_count': present_count,
            'missed_count': absent_count,
            'attendance_percentage': round(pct, 2),
            'last_attendance_date': last_record.marked_at.strftime('%Y-%m-%d') if last_record and last_record.marked_at else 'N/A',
            'created_at': self.created_at.strftime('%Y-%m-%d') if self.created_at else None
        }

class Event(db.Model):
    __tablename__ = 'events'
    
    id = db.Column(db.Integer, primary_key=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubs.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=True)
    banner_url = db.Column(db.String(255), nullable=True)
    event_date = db.Column(db.Date, nullable=False)
    event_time = db.Column(db.String(50), nullable=False, default='10:00 AM - 01:00 PM')
    venue = db.Column(db.String(150), nullable=False)
    number_of_days = db.Column(db.Integer, default=1)
    status = db.Column(db.String(20), default='UPCOMING') # 'UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED'
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    sessions = db.relationship('AttendanceSession', backref='event', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        total_records = 0
        present_count = 0
        absent_count = 0
        for s in self.sessions:
            total_records += len(s.records)
            present_count += len([r for r in s.records if r.status == 'PRESENT'])
            absent_count += len([r for r in s.records if r.status == 'ABSENT'])

        pct = (present_count / total_records * 100) if total_records > 0 else 0.0

        now_ist = datetime.now(IST)
        ev_date = self.event_date if isinstance(self.event_date, date) else date.today()
        start_t = parse_event_start_time(self.event_time)
        start_dt = datetime.combine(ev_date, start_t, tzinfo=IST)
        edit_deadline_dt = start_dt - timedelta(hours=2)
        attendance_deadline_dt = start_dt + timedelta(hours=2)

        can_edit = now_ist < edit_deadline_dt

        # Dynamic lifecycle status
        if self.status == 'CANCELLED':
            lifecycle_status = 'CANCELLED'
        else:
            submitted_session = any(s.state == 'SUBMITTED' for s in self.sessions)
            if submitted_session:
                lifecycle_status = 'COMPLETED'
            elif now_ist < start_dt:
                lifecycle_status = 'ASSIGNED'
            elif start_dt <= now_ist < attendance_deadline_dt:
                lifecycle_status = 'ATTENDANCE OPEN'
            else:
                lifecycle_status = 'ATTENDANCE CLOSED'

        return {
            'id': self.id,
            'club_id': self.club_id,
            'club_name': self.club.name if self.club else '',
            'title': self.title,
            'description': self.description,
            'banner_url': self.banner_url,
            'event_date': self.event_date.strftime('%Y-%m-%d') if self.event_date else None,
            'day_of_week': self.event_date.strftime('%A') if self.event_date else '',
            'event_time': self.event_time,
            'venue': self.venue,
            'number_of_days': self.number_of_days,
            'status': self.status,
            'lifecycle_status': lifecycle_status,
            'edit_deadline_iso': edit_deadline_dt.isoformat(),
            'edit_deadline_display': edit_deadline_dt.strftime('%d-%m-%Y %I:%M %p'),
            'can_edit_program': can_edit,
            'total_attendees': total_records,
            'present_count': present_count,
            'absent_count': absent_count,
            'attendance_percentage': round(pct, 2),
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }

class AttendanceSession(db.Model):
    __tablename__ = 'attendance_sessions'
    
    id = db.Column(db.Integer, primary_key=True)
    event_id = db.Column(db.Integer, db.ForeignKey('events.id'), nullable=False)
    marked_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    session_date = db.Column(db.DateTime, default=datetime.utcnow)
    state = db.Column(db.String(20), default='DRAFT') # 'DRAFT', 'SUBMITTED', 'LOCKED'

    records = db.relationship('AttendanceRecord', backref='session', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            'id': self.id,
            'event_id': self.event_id,
            'state': self.state,
            'session_date': self.session_date.strftime('%Y-%m-%d %H:%M:%S') if self.session_date else None,
            'total_records': len(self.records),
            'present_count': len([r for r in self.records if r.status == 'PRESENT']),
            'absent_count': len([r for r in self.records if r.status == 'ABSENT'])
        }

class AttendanceRecord(db.Model):
    __tablename__ = 'attendance_records'
    
    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey('attendance_sessions.id'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    status = db.Column(db.String(20), nullable=False, default='ABSENT') # ONLY 'PRESENT' or 'ABSENT'
    remarks = db.Column(db.String(255), nullable=True)
    marked_at = db.Column(db.DateTime, default=datetime.utcnow)

    corrections = db.relationship('AttendanceCorrection', backref='record', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            'id': self.id,
            'session_id': self.session_id,
            'student_id': self.student_id,
            'roll_number': self.student.roll_number if self.student else '',
            'student_name': self.student.student_name if self.student else '',
            'department': self.student.department if self.student else '',
            'shift': self.student.shift if self.student else '',
            'year': self.student.year if self.student else '',
            'status': self.status,
            'remarks': self.remarks,
            'marked_at': self.marked_at.strftime('%Y-%m-%d %H:%M:%S') if self.marked_at else None
        }

class AttendanceCorrection(db.Model):
    __tablename__ = 'attendance_corrections'
    
    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(db.Integer, db.ForeignKey('attendance_records.id'), nullable=False)
    requested_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    reviewed_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    previous_status = db.Column(db.String(20), nullable=False)
    requested_status = db.Column(db.String(20), nullable=False)
    reason = db.Column(db.Text, nullable=False)
    review_status = db.Column(db.String(20), default='PENDING') # 'PENDING', 'APPROVED', 'REJECTED'
    requested_at = db.Column(db.DateTime, default=datetime.utcnow)
    reviewed_at = db.Column(db.DateTime, nullable=True)

    requested_by = db.relationship('User', foreign_keys=[requested_by_user_id])
    reviewed_by = db.relationship('User', foreign_keys=[reviewed_by_user_id])

    def to_dict(self):
        return {
            'id': self.id,
            'record_id': self.record_id,
            'student_name': self.record.student.student_name if self.record and self.record.student else '',
            'roll_number': self.record.student.roll_number if self.record and self.record.student else '',
            'event_title': self.record.session.event.title if self.record and self.record.session and self.record.session.event else '',
            'club_name': self.record.session.event.club.name if self.record and self.record.session and self.record.session.event and self.record.session.event.club else '',
            'previous_status': self.previous_status,
            'requested_status': self.requested_status,
            'reason': self.reason,
            'review_status': self.review_status,
            'requested_by_name': self.requested_by.full_name if self.requested_by else '',
            'reviewed_by_name': self.reviewed_by.full_name if self.reviewed_by else '',
            'requested_at': self.requested_at.strftime('%Y-%m-%d %H:%M:%S') if self.requested_at else None,
            'reviewed_at': self.reviewed_at.strftime('%Y-%m-%d %H:%M:%S') if self.reviewed_at else None
        }

class DispatchRecord(db.Model):
    __tablename__ = 'dispatch_records'
    
    id = db.Column(db.Integer, primary_key=True)
    sent_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    sent_to_coordinator_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    club_id = db.Column(db.Integer, db.ForeignKey('clubs.id'), nullable=False)
    event_id = db.Column(db.Integer, db.ForeignKey('events.id'), nullable=False)
    report_type = db.Column(db.String(50), default='OFFICIAL_OD_PDF')
    dispatched_at = db.Column(db.DateTime, default=datetime.utcnow)
    status = db.Column(db.String(20), default='SENT')

    sent_by = db.relationship('User', foreign_keys=[sent_by_user_id])
    sent_to = db.relationship('User', foreign_keys=[sent_to_coordinator_id])
    club = db.relationship('Club')
    event = db.relationship('Event')

    def to_dict(self):
        return {
            'id': self.id,
            'sent_by': self.sent_by.full_name if self.sent_by else '',
            'sent_to': self.sent_to.full_name if self.sent_to else 'All Coordinators',
            'club_name': self.club.name if self.club else '',
            'event_title': self.event.title if self.event else '',
            'report_type': self.report_type,
            'dispatched_at': self.dispatched_at.strftime('%Y-%m-%d %H:%M:%S') if self.dispatched_at else None,
            'status': self.status
        }

class ActivityLog(db.Model):
    __tablename__ = 'activity_logs'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    action = db.Column(db.String(100), nullable=False)
    details = db.Column(db.Text, nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'user_name': self.user.full_name if self.user else 'System',
            'user_role': self.user.role if self.user else 'SYSTEM',
            'action': self.action,
            'details': self.details,
            'timestamp': self.timestamp.strftime('%Y-%m-%d %H:%M:%S') if self.timestamp else None
        }

class Notification(db.Model):
    __tablename__ = 'notifications'
    
    id = db.Column(db.Integer, primary_key=True)
    recipient_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    type = db.Column(db.String(50), nullable=False) # 'CORRECTION_REQUESTED', 'CORRECTION_APPROVED', 'CORRECTION_REJECTED', 'OD_DISPATCHED'
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    club_id = db.Column(db.Integer, db.ForeignKey('clubs.id'), nullable=True)
    program_id = db.Column(db.Integer, db.ForeignKey('events.id'), nullable=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=True)
    correction_request_id = db.Column(db.Integer, db.ForeignKey('attendance_corrections.id'), nullable=True)
    is_read = db.Column(db.Boolean, default=False, index=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    read_at = db.Column(db.DateTime, nullable=True)

    recipient = db.relationship('User', foreign_keys=[recipient_user_id], backref='notifications')
    club = db.relationship('Club')
    event = db.relationship('Event')
    student = db.relationship('Student')
    correction = db.relationship('AttendanceCorrection')

    def to_dict(self):
        return {
            'id': self.id,
            'recipient_user_id': self.recipient_user_id,
            'type': self.type,
            'title': self.title,
            'message': self.message,
            'club_id': self.club_id,
            'club_name': self.club.name if self.club else None,
            'program_id': self.program_id,
            'program_title': self.event.title if self.event else None,
            'student_id': self.student_id,
            'student_name': self.student.student_name if self.student else None,
            'roll_number': self.student.roll_number if self.student else None,
            'correction_request_id': self.correction_request_id,
            'is_read': self.is_read,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'read_at': self.read_at.strftime('%Y-%m-%d %H:%M:%S') if self.read_at else None
        }


class PasswordResetOTP(db.Model):
    __tablename__ = 'password_reset_otps'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    otp_hash = db.Column(db.String(64), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    is_used = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    user = db.relationship('User', foreign_keys=[user_id])
