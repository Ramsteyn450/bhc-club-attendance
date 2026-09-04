from functools import wraps
from flask import jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from models import User

def role_required(allowed_roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            current_user_id = get_jwt_identity()
            user = User.query.get(int(current_user_id))
            if not user or not user.is_active:
                return jsonify({"message": "User account inactive or unauthorized"}), 401
            if user.role not in allowed_roles:
                return jsonify({"message": f"Access denied. Requires one of roles: {', '.join(allowed_roles)}"}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator

def enforce_club_access(requested_club_id):
    """
    Enforces that a CLUB_ADMIN can ONLY access their own assigned club_id.
    Super Admins and Coordinators can access any club_id.
    """
    verify_jwt_in_request()
    current_user_id = get_jwt_identity()
    user = User.query.get(int(current_user_id))
    if not user or not user.is_active:
        return False, "Unauthorized"

    if user.role in ['SUPER_ADMIN', 'COORDINATOR']:
        return True, None

    if user.role == 'CLUB_ADMIN':
        if str(user.club_id) != str(requested_club_id):
            return False, f"Access denied. You are only authorized to access your assigned Club ID {user.club_id}."
        return True, None

    return False, "Access denied"

def get_current_user():
    try:
        verify_jwt_in_request()
        user_id = get_jwt_identity()
        return User.query.get(int(user_id))
    except Exception:
        return None
