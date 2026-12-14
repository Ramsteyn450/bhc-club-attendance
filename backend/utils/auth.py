from functools import wraps
import re
from flask import jsonify
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from models import User


def validate_password_strength(password):
    """Validate password complexity: >=8 chars, upper, lower, digit, and special character."""
    if not password or len(password) < 8:
        return False, "Password must be at least 8 characters long."
    if not re.search(r'[A-Z]', password):
        return False, "Password must contain at least one uppercase letter."
    if not re.search(r'[a-z]', password):
        return False, "Password must contain at least one lowercase letter."
    if not re.search(r'\d', password):
        return False, "Password must contain at least one number."
    if not re.search(r'[^A-Za-z0-9]', password):
        return False, "Password must contain at least one special character (e.g. @, #, $, !)."
    return True, None


def _get_verified_active_user():
    """Verify JWT claims (including token_version revocation) and active account state."""
    verify_jwt_in_request()
    claims = get_jwt() or {}
    if claims.get('pwd_change_only'):
        return None, "Temporary password change required before accessing this resource.", 403

    current_user_id = get_jwt_identity()
    user = User.query.get(int(current_user_id))
    if not user:
        return None, "User account not found or unauthorized.", 401

    if int(claims.get('tv', 0)) != int(user.token_version or 0):
        return None, "Session expired or revoked due to account security update. Please sign in again.", 401

    if not user.is_active or (user.account_state or 'ACTIVE') != 'ACTIVE':
        return None, "Account is deactivated. Please contact your Super Admin.", 403

    return user, None, 200


def role_required(allowed_roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user, err_msg, code = _get_verified_active_user()
            if not user:
                return jsonify({"message": err_msg}), code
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
    user, err_msg, _ = _get_verified_active_user()
    if not user:
        return False, err_msg

    if user.role in ['SUPER_ADMIN', 'COORDINATOR']:
        return True, None

    if user.role == 'CLUB_ADMIN':
        if str(user.club_id) != str(requested_club_id):
            return False, f"Access denied. You are only authorized to access your assigned Club ID {user.club_id}."
        return True, None

    return False, "Access denied"


def get_current_user():
    try:
        user, _, _ = _get_verified_active_user()
        return user
    except Exception:
        return None
