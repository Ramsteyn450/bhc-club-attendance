from app import app, db
from models import User, Club, Student, Event, AttendanceSession, AttendanceRecord, ActivityLog
from database import seed_data

with app.app_context():
    print("Resetting database schema to apply 30 students per club (960 total)...")
    db.drop_all()
    db.create_all()
    seed_data()
    print("Database successfully reseeded with 30 students per club!")
