import os
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config import Config
from models import db
from database import init_db

from routes.auth_routes import auth_bp
from routes.admin_routes import admin_bp
from routes.club_routes import club_bp
from routes.attendance_routes import attendance_bp
from routes.report_routes import report_bp
from routes.notification_routes import notification_bp

def create_app():
    app = Flask(__name__, static_folder='../frontend/dist')
    app.config.from_object(Config)

    # Configure CORS dynamically for production & development
    origins_cfg = app.config.get('CORS_ALLOWED_ORIGINS', '*')
    if origins_cfg and origins_cfg != '*':
        allowed_origins = [o.strip() for o in origins_cfg.split(',') if o.strip()]
    else:
        allowed_origins = '*'

    CORS(app, resources={
        r"/api/*": {
            "origins": allowed_origins,
            "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization", "X-Requested-With"]
        }
    })

    # Test database connectivity and gracefully fallback if primary DB is offline/unconfigured
    from sqlalchemy import create_engine, text
    try:
        engine = create_engine(
            app.config['SQLALCHEMY_DATABASE_URI'],
            **app.config.get('SQLALCHEMY_ENGINE_OPTIONS', {})
        )
        connection = engine.connect()
        connection.close()
        engine.dispose()
        print("[DATABASE] Successfully connected to primary database.")
    except Exception as e:
        print(f"[DATABASE WARNING] Primary DB connection failed ({e}). Falling back to SQLite database at {app.config['FALLBACK_DATABASE_URI']}.")
        app.config['SQLALCHEMY_DATABASE_URI'] = app.config['FALLBACK_DATABASE_URI']
        app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {}

    # Initialize extensions
    db.init_app(app)
    jwt = JWTManager(app)

    # Register Blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(club_bp)
    app.register_blueprint(attendance_bp)
    app.register_blueprint(report_bp)
    app.register_blueprint(notification_bp)

    # Production Health Check Endpoints (used by Railway, uptime monitors, etc.)
    @app.route('/health', methods=['GET'])
    @app.route('/api/health', methods=['GET'])
    def health_check():
        db_status = "connected"
        try:
            db.session.execute(text("SELECT 1"))
        except Exception:
            db_status = "degraded"

        return jsonify({
            'status': 'ok',
            'database': db_status,
            'system': 'Bishop Heber College Club Attendance Management System',
            'version': '1.0.0'
        }), 200

    # Serve uploaded banner images safely
    uploads_folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads')
    os.makedirs(uploads_folder, exist_ok=True)

    @app.route('/uploads/<path:filename>')
    def serve_upload(filename):
        return send_from_directory(uploads_folder, filename)

    # Production JSON Error Handlers (never expose internal tracebacks to users)
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({'message': 'Resource not found'}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({'message': 'An internal server error occurred. Please try again later.'}), 500

    # Safe database initialization (Creates tables and seeds only if uninitialized)
    init_db(app)

    return app

app = create_app()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug_mode = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    app.run(host='0.0.0.0', port=port, debug=debug_mode)
