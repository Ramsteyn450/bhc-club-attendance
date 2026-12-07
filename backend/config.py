import os
import re
from datetime import timedelta

BASE_DIR = os.path.abspath(os.path.dirname(__file__))

def get_database_uri():
    # 1. Direct DATABASE_URL (Render/Neon PostgreSQL or Railway/TiDB MySQL)
    db_url = (os.environ.get('DATABASE_URL') or os.environ.get('MYSQL_URL') or '').strip()
    if db_url:
        # Normalize postgres:// to postgresql:// for SQLAlchemy 2.0
        if db_url.startswith('postgres://'):
            return db_url.replace('postgres://', 'postgresql://', 1)
        # Normalize mysql:// to mysql+pymysql:// for PyMySQL driver
        if db_url.startswith('mysql://'):
            return db_url.replace('mysql://', 'mysql+pymysql://', 1)
        return db_url

    # 2. Individual MySQL Environment Variables (support both standard and Railway naming)
    user = os.environ.get('MYSQL_USER') or os.environ.get('MYSQLUSER', 'root')
    password = os.environ.get('MYSQL_PASSWORD') or os.environ.get('MYSQLPASSWORD', '')
    host = os.environ.get('MYSQL_HOST') or os.environ.get('MYSQLHOST', 'localhost')
    port = os.environ.get('MYSQL_PORT') or os.environ.get('MYSQLPORT', '3306')
    db_name = os.environ.get('MYSQL_DB') or os.environ.get('MYSQL_DATABASE') or os.environ.get('MYSQLDATABASE', 'bhc_club_attendance')

    if password:
        return f"mysql+pymysql://{user}:{password}@{host}:{port}/{db_name}"
    else:
        return f"mysql+pymysql://{user}@{host}:{port}/{db_name}"

class Config:
    ENVIRONMENT = os.environ.get('ENVIRONMENT', os.environ.get('FLASK_ENV', 'production'))
    SECRET_KEY = os.environ.get('SECRET_KEY', 'bhc_erp_production_secret_key_autonomous_2026')
    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'bhc_jwt_erp_production_key_autonomous_2026')
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=12)
    
    # Database Configuration
    SQLALCHEMY_DATABASE_URI = get_database_uri()
    FALLBACK_DATABASE_URI = f"sqlite:///{os.path.join(BASE_DIR, 'bhc_club_attendance.db')}"
    
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_recycle": 280,
        "pool_pre_ping": True
    }
    
    # CORS Configuration
    CORS_ALLOWED_ORIGINS = os.environ.get('CORS_ALLOWED_ORIGINS', '*')
    APP_URL = os.environ.get('APP_URL', '')
    
    # Upload Configuration
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads')
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024
