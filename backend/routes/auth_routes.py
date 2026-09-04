from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from models import db, User, Club, ActivityLog
from utils.auth import get_current_user

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    raw_identifier = str(data.get('email', '')).strip().lower()
    password = str(data.get('password', '')).strip()

    if not raw_identifier or not password:
        return jsonify({'message': 'Email/User ID and password are required'}), 400

    # Auto-normalize username to institutional email if domain omitted
    if '@' not in raw_identifier:
        email = f"{raw_identifier}@bhc.edu.in"
    else:
        email = raw_identifier

    # Self-healing database check: if tables or users missing, initialize & seed immediately
    try:
        user = User.query.filter_by(email=email).first()
        if not user:
            # Check if database is empty and auto-seed
            from database import seed_data
            if not User.query.first():
                db.create_all()
                seed_data()
                user = User.query.filter_by(email=email).first()
    except Exception as db_err:
        print("[DATABASE AUTO-INIT ERROR]:", db_err)
        from database import init_db
        from flask import current_app
        init_db(current_app)
        user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({'message': 'Invalid credentials. Please check your registered email and password.'}), 401

    if not user.is_active:
        return jsonify({'message': 'Your account is deactivated. Please contact your Super Admin.'}), 403

    # Generate JWT token with string identity
    access_token = create_access_token(identity=str(user.id))

    # Retrieve club details if user is a CLUB_ADMIN
    club_info = None
    if user.role == 'CLUB_ADMIN' and user.club_id:
        club = Club.query.get(user.club_id)
        if club:
            club_info = club.to_dict()

    log = ActivityLog(
        user_id=user.id,
        action="USER_LOGIN",
        details=f"User {user.email} logged in successfully with role {user.role}"
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({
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
    email = data.get('email', '').strip().lower()

    user = User.query.filter_by(email=email).first()
    if not user:
        return jsonify({'message': 'If this institutional email exists, a password reset request has been logged.'}), 200

    log = ActivityLog(
        user_id=user.id,
        action="FORGOT_PASSWORD_REQUEST",
        details=f"User requested password reset for {email}"
    )
    db.session.add(log)
    db.session.commit()

    return jsonify({'message': 'Password reset request logged. Please contact your Super Admin or Deanery of Extension Activities for verification.'}), 200
