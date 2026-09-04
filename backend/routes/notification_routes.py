from datetime import datetime
from flask import Blueprint, request, jsonify
from models import db, Notification
from utils.auth import get_current_user, role_required

notification_bp = Blueprint('notification', __name__, url_prefix='/api/notifications')

@notification_bp.route('', methods=['GET'])
def get_notifications():
    current_user = get_current_user()
    if not current_user:
        return jsonify({'message': 'Unauthorized'}), 401

    limit = request.args.get('limit', 50, type=int)
    notifications = Notification.query.filter_by(recipient_user_id=current_user.id)\
        .order_by(Notification.created_at.desc())\
        .limit(limit)\
        .all()

    unread_count = Notification.query.filter_by(recipient_user_id=current_user.id, is_read=False).count()

    return jsonify({
        'notifications': [n.to_dict() for n in notifications],
        'unread_count': unread_count
    }), 200

@notification_bp.route('/unread-count', methods=['GET'])
def get_unread_count():
    current_user = get_current_user()
    if not current_user:
        return jsonify({'message': 'Unauthorized'}), 401

    unread_count = Notification.query.filter_by(recipient_user_id=current_user.id, is_read=False).count()
    return jsonify({'unread_count': unread_count}), 200

@notification_bp.route('/<int:notification_id>/read', methods=['PATCH'])
def mark_as_read(notification_id):
    current_user = get_current_user()
    if not current_user:
        return jsonify({'message': 'Unauthorized'}), 401

    notification = Notification.query.get(notification_id)
    if not notification:
        return jsonify({'message': 'Notification not found'}), 404

    # Security check: User can only mark their own notification
    if notification.recipient_user_id != current_user.id:
        return jsonify({'message': 'Access denied'}), 403

    if not notification.is_read:
        notification.is_read = True
        notification.read_at = datetime.utcnow()
        db.session.commit()

    return jsonify({'message': 'Notification marked as read', 'notification': notification.to_dict()}), 200

@notification_bp.route('/mark-all-read', methods=['POST'])
def mark_all_as_read():
    current_user = get_current_user()
    if not current_user:
        return jsonify({'message': 'Unauthorized'}), 401

    unread = Notification.query.filter_by(recipient_user_id=current_user.id, is_read=False).all()
    now = datetime.utcnow()
    for n in unread:
        n.is_read = True
        n.read_at = now

    db.session.commit()
    return jsonify({'message': 'All notifications marked as read', 'marked_count': len(unread)}), 200
