import hashlib
import re
import secrets
from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, get_jwt, get_jwt_identity, verify_jwt_in_request
from sqlalchemy import func
from models import db, User, Club, ActivityLog, Notification, PasswordResetOTP
from utils.auth import get_current_user, validate_password_strength
from utils.mailer import is_email_provider_configured, send_email

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

COORD_PASSWORDS = {
    "01": "Coord01@Dean2026",
    "02": "Coord02@Club2026",
    "03": "Coord03@Extn2026",
    "04": "Coord04@Stud2026",
}

@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    raw_identifier = str(data.get('email', '')).strip().lower()
    password = str(data.get('password', '')).strip()

    if not raw_identifier or not password:
        return jsonify({'message': 'Email/User ID and password are required'}), 400

    # Ensure database schema and seed exist only if database is completely empty
    try:
        if User.query.count() == 0:
            from database import init_db
            from flask import current_app
            init_db(current_app)
    except Exception as e:
        print("[DATABASE LOOKUP ERROR, RE-INITIALIZING]:", e)
        db.create_all()

    # Lookup by exact email OR User ID (user_code) OR short @bhc.edu.in identifier
    user = User.query.filter(func.lower(User.email) == raw_identifier).first()
    if not user:
        user = User.query.filter(func.lower(User.user_code) == raw_identifier).first()
    if not user and '@' not in raw_identifier:
        user = User.query.filter(func.lower(User.email) == f"{raw_identifier}@bhc.edu.in").first()

    if not user:
        return jsonify({'message': 'Invalid credentials. User not found.'}), 401

    if not user.is_active or (user.account_state or 'ACTIVE') != 'ACTIVE':
        return jsonify({'message': 'Your account is deactivated. Please contact your Super Admin.'}), 403

    # Verify password hash strictly via bcrypt/werkzeug check (never bypass reset passwords)
    valid_password = False
    was_legacy_hash = not (user.password_hash or '').startswith(('$2a$', '$2b$', '$2y$'))
    try:
        if user.check_password(password):
            valid_password = True
            if was_legacy_hash:
                db.session.commit()
    except Exception:
        valid_password = False

    if not valid_password:
        return jsonify({'message': 'Invalid credentials. Please check your registered email/User ID and password.'}), 401

    # Force password change on next login if temporary password is active
    if user.must_change_password:
        change_token = create_access_token(
            identity=str(user.id),
            expires_delta=timedelta(minutes=15),
            additional_claims={'tv': user.token_version or 0, 'pwd_change_only': True}
        )
        return jsonify({
            'requires_password_change': True,
            'change_token': change_token,
            'message': 'Temporary password verified. You must set a new permanent password before continuing.',
            'user': {
                'id': user.id,
                'user_code': user.user_code,
                'email': user.email,
                'full_name': user.full_name,
                'role': user.role
            }
        }), 200

    # Update last_login_at and issue full session token with token_version claim
    user.last_login_at = datetime.utcnow()
    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={'tv': user.token_version or 0}
    )

    club_info = None
    if user.role == 'CLUB_ADMIN' and user.club_id:
        club = Club.query.get(user.club_id)
        if club:
            club_info = club.to_dict()

    try:
        log = ActivityLog(
            user_id=user.id,
            action="USER_LOGIN",
            details=f"User {user.email} ({user.user_code or f'ID #{user.id}'}) logged in successfully with role {user.role}."
        )
        db.session.add(log)
        db.session.commit()
    except Exception:
        db.session.rollback()

    return jsonify({
        'token': access_token,
        'user': user.to_dict(),
        'club': club_info
    }), 200


@auth_bp.route('/complete-password-change', methods=['POST'])
def complete_password_change():
    verify_jwt_in_request()
    claims = get_jwt() or {}
    if not claims.get('pwd_change_only'):
        return jsonify({'message': 'Invalid password change session token.'}), 403

    user_id = int(get_jwt_identity())
    user = User.query.get(user_id)
    if not user or not user.is_active or (user.account_state or 'ACTIVE') != 'ACTIVE':
        return jsonify({'message': 'Account inactive or unauthorized.'}), 403

    if int(claims.get('tv', 0)) != int(user.token_version or 0):
        return jsonify({'message': 'Password change session has expired or been revoked.'}), 401

    data = request.get_json() or {}
    new_password = str(data.get('new_password', '')).strip()
    confirm_password = str(data.get('confirm_password', '')).strip()

    if new_password != confirm_password:
        return jsonify({'message': 'New password and confirmation password do not match.'}), 400

    ok_strength, strength_err = validate_password_strength(new_password)
    if not ok_strength:
        return jsonify({'message': strength_err}), 400

    if user.check_password(new_password):
        return jsonify({'message': 'New password must be different from your temporary password.'}), 400

    user.set_password(new_password)
    user.must_change_password = False
    user.token_version = (user.token_version or 0) + 1
    user.last_login_at = datetime.utcnow()

    log = ActivityLog(
        user_id=user.id,
        action="PASSWORD_CHANGED_BY_USER",
        details=f"User {user.email} ({user.user_code or f'ID #{user.id}'}) completed mandatory temporary password change."
    )
    db.session.add(log)
    db.session.commit()

    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={'tv': user.token_version}
    )

    club_info = None
    if user.role == 'CLUB_ADMIN' and user.club_id:
        club = Club.query.get(user.club_id)
        if club:
            club_info = club.to_dict()

    return jsonify({
        'message': 'Password updated successfully. Signing you in.',
        'token': access_token,
        'user': user.to_dict(),
        'club': club_info
    }), 200

@auth_bp.route('/me', methods=['GET'])
def get_profile():
    user = get_current_user()
    if not user:
        return jsonify({'message': 'Unauthorized'}), 401

    club_info = None
    if user.role == 'CLUB_ADMIN' and user.club_id:
        club = Club.query.get(user.club_id)
        if club:
            club_info = club.to_dict()

    return jsonify({
        'user': user.to_dict(),
        'club': club_info
    }), 200

@auth_bp.route('/forgot-password', methods=['POST'])
def forgot_password():
    data = request.get_json() or {}
    raw_identifier = str(data.get('email', '')).strip().lower()
    if not raw_identifier:
        return jsonify({'message': 'Registered email address is required.'}), 400

    email = raw_identifier if '@' in raw_identifier else f"{raw_identifier}@bhc.edu.in"

    user = User.query.filter(func.lower(User.email) == email).first()
    if not user:
        return jsonify({'message': f'No registered account found for {email}.'}), 404

    db.create_all()

    # Invalidate previous unused OTPs for this user
    PasswordResetOTP.query.filter_by(user_id=user.id, is_used=False).update({'is_used': True})

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    otp_hash = hashlib.sha256(otp_code.encode('utf-8')).hexdigest()
    otp_record = PasswordResetOTP(
        user_id=user.id,
        otp_hash=otp_hash,
        expires_at=datetime.utcnow() + timedelta(minutes=15),
        is_used=False
    )
    db.session.add(otp_record)

    log = ActivityLog(
        user_id=user.id,
        action="FORGOT_PASSWORD_REQUEST",
        details=f"User {user.full_name} ({user.email}) requested a password reset."
    )
    db.session.add(log)

    super_admins = User.query.filter_by(role='SUPER_ADMIN', is_active=True).all()
    for admin in super_admins:
        if admin.id != user.id:
            notif = Notification(
                recipient_user_id=admin.id,
                type="PASSWORD_RESET_REQUEST",
                title="Password Reset Request",
                message=f"User {user.full_name} ({user.email}) [ID #{user.id}] requested a password reset.",
                club_id=user.club_id,
                is_read=False
            )
            db.session.add(notif)

    db.session.commit()

    # Send real email when an email provider (Resend / Brevo / SMTP) is configured
    email_sent = False
    provider_configured = is_email_provider_configured()
    delivered_to = None

    if provider_configured:
        subject = f"BHC Club ERP — Password Reset OTP ({user.email})"
        text_body = (
            f"Bishop Heber College — Club Attendance Management System\n\n"
            f"Account: {user.full_name} ({user.email})\n"
            f"Password Reset OTP: {otp_code}\n\n"
            f"This OTP expires in 15 minutes. If you did not request this reset, please ignore this email."
        )
        html_body = (
            f"<div style='font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;'>"
            f"<h2 style='color:#0B192E;margin:0 0 8px;'>BHC Club Attendance ERP</h2>"
            f"<p style='color:#475569;font-size:14px;'>Password reset requested for <strong>{user.full_name}</strong> ({user.email}).</p>"
            f"<div style='background:#f1f5f9;padding:16px;border-radius:8px;text-align:center;margin:16px 0;'>"
            f"<span style='font-size:12px;color:#64748b;display:block;'>ONE-TIME VERIFICATION CODE</span>"
            f"<strong style='font-size:28px;letter-spacing:6px;color:#7C3AED;'>{otp_code}</strong>"
            f"</div>"
            f"<p style='color:#64748b;font-size:12px;'>This OTP expires in 15 minutes.</p>"
            f"</div>"
        )

        # Send directly to user's email if not an internal placeholder domain, else send to Super Admin alert inbox
        target_mail = user.email
        ok, _, _ = send_email(target_mail, subject, html_body, text_body)
        if ok:
            email_sent = True
            delivered_to = target_mail

        # Also notify Super Admin inbox for institutional oversight if another account requested reset
        if super_admins:
            admin_email = super_admins[0].email
            if admin_email and admin_email.lower() != target_mail.lower():
                ok_admin, _, _ = send_email(admin_email, subject, html_body, text_body)
                if ok_admin and not email_sent:
                    email_sent = True
                    delivered_to = admin_email

    if email_sent:
        return jsonify({
            'message': f'A 6-digit OTP has been sent to {delivered_to}. Enter the OTP below to set your new password.',
            'email_sent': True,
            'delivered_to': delivered_to,
            'can_verify_otp': True
        }), 200

    return jsonify({
        'message': f'Password reset request for {user.email} has been logged for Super Admin approval. (Email delivery is not configured on the server yet: add RESEND_API_KEY or BREVO_API_KEY in Render Environment Variables to receive OTP emails.)',
        'email_sent': False,
        'provider_configured': provider_configured,
        'can_verify_otp': False
    }), 200


@auth_bp.route('/reset-password-otp', methods=['POST'])
def reset_password_with_otp():
    data = request.get_json() or {}
    raw_identifier = str(data.get('email', '')).strip().lower()
    otp = str(data.get('otp', '')).strip()
    new_password = str(data.get('new_password', '')).strip()

    if not raw_identifier or not otp or not new_password:
        return jsonify({'message': 'Email, OTP code, and new password are required.'}), 400
    ok_strength, strength_err = validate_password_strength(new_password)
    if not ok_strength:
        return jsonify({'message': strength_err}), 400

    email = raw_identifier if '@' in raw_identifier else f"{raw_identifier}@bhc.edu.in"
    user = User.query.filter((func.lower(User.email) == email) | (func.lower(User.user_code) == raw_identifier)).first()
    if not user:
        return jsonify({'message': 'Account not found.'}), 404

    otp_hash = hashlib.sha256(otp.encode('utf-8')).hexdigest()
    otp_record = PasswordResetOTP.query.filter_by(
        user_id=user.id,
        otp_hash=otp_hash,
        is_used=False
    ).order_by(PasswordResetOTP.created_at.desc()).first()

    if not otp_record or otp_record.expires_at < datetime.utcnow():
        return jsonify({'message': 'Invalid or expired OTP code. Please request a new reset.'}), 400

    otp_record.is_used = True
    user.set_password(new_password)
    user.must_change_password = False
    user.token_version = (user.token_version or 0) + 1

    log = ActivityLog(
        user_id=user.id,
        action="PASSWORD_RESET_BY_OTP",
        details=f"User {user.email} completed password reset using email OTP."
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': f'Password updated successfully for {user.email}. You can now sign in with your new password.'}), 200
