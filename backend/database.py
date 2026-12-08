from models import db, User, Club, Student, Event, AttendanceSession, AttendanceRecord, ActivityLog
from datetime import datetime, date, timedelta

CATEGORIES = [
    "Extension Activities", "Social Service", "Defence & Discipline", 
    "Health & Emergency", "Cultural & Arts", "Ecological Awareness", 
    "Academic & Intellectual", "Sports & Fitness", "Career & Innovation"
]

DEPARTMENTS = [
    "Computer Science", "Information Technology", "Commerce", "Business Administration",
    "Mathematics", "Physics", "Chemistry", "English", "Economics", "Social Work"
]

FIRST_NAMES = [
    "Karthik", "Priya", "Anand", "Divya", "Suresh", "Kavitha", "Vijay", "Deepa", 
    "Rajesh", "Meena", "Vignesh", "Lakshmi", "Ganesh", "Subha", "Arun", "Surya", 
    "Pavithra", "Dinesh", "Ramya", "Hari", "Pradeep", "Aswini", "Bala", "Gokul", 
    "Nivedha", "Santhosh", "Janani", "Preeti", "Kalyan", "Saravanan"
]

LAST_NAMES = [
    "Ramanathan", "Sundaram", "Krishnan", "Natarajan", "Subramanian", "Murugan", 
    "Srinivasan", "Balasubramanian", "Iyengar", "Venkatesh", "Ganesan", "Moorthy", 
    "Chandrasekaran", "Rajagopalan", "Pillai"
]

PROGRAM_NAMES = [
    "Orientation Programme 2026",
    "Leadership & Skill Workshop",
    "Community Awareness Drive",
    "Annual Extension Service Camp",
    "Environmental & Tree Plantation Festival"
]

def sync_superadmin_credentials():
    """Ensure Super Admin account uses the configured institutional/admin email & password."""
    target_email = "rr4325812@gmail.com"
    target_pass = "Eren3#tdf"
    try:
        super_user = User.query.filter_by(role="SUPER_ADMIN").first()
        if super_user:
            if (super_user.email or "").strip().lower() != target_email:
                super_user.email = target_email
                super_user.set_password(target_pass)
                db.session.commit()
                print(f"[DATABASE] Migrated Super Admin account to {target_email}.")
        else:
            super_user = User(
                full_name="Dr. S. Albert (Super Admin)",
                email=target_email,
                role="SUPER_ADMIN",
                club_id=None,
                is_active=True
            )
            super_user.set_password(target_pass)
            db.session.add(super_user)
            db.session.commit()
            print(f"[DATABASE] Created Super Admin account {target_email}.")
    except Exception as e:
        db.session.rollback()
        print("[SUPERADMIN SYNC NOTE]:", str(e))

def init_db(app):
    with app.app_context():
        try:
            db.create_all()
            seed_data()
            sync_superadmin_credentials()
        except Exception as e:
            try:
                db.session.rollback()
            except Exception:
                pass
            print("[DATABASE INIT NOTE]:", str(e))

def seed_data():
    try:
        if User.query.first():
            return # Already seeded
    except Exception:
        db.create_all()

    print("Seeding database with 32 BHC Clubs, 32 Admins, 4 Coordinators, 1 Super Admin, 640 Dummy Students, and 96 Allocated Programs (3-5 per club)...")

    # 1. Super Admin
    super_admin = User(
        full_name="Dr. S. Albert (Super Admin)",
        email="rr4325812@gmail.com",
        role="SUPER_ADMIN",
        club_id=None,
        is_active=True
    )
    super_admin.set_password("Eren3#tdf")
    db.session.add(super_admin)

    # 2. Four Coordinators (Distinct passwords for each)
    coord_info = [
        ("Dr. V. Anand (Coordinator 01 - Deanery)", "coordinator01@bhc.edu.in", "Coord01@Dean2026"),
        ("Prof. R. Christopher (Coordinator 02 - Overall)", "coordinator02@bhc.edu.in", "Coord02@Club2026"),
        ("Dr. M. Senthil (Coordinator 03 - Extension)", "coordinator03@bhc.edu.in", "Coord03@Extn2026"),
        ("Dr. K. Rajan (Coordinator 04 - Student Affairs)", "coordinator04@bhc.edu.in", "Coord04@Stud2026")
    ]
    for c_name, c_mail, c_pass in coord_info:
        coord = User(
            full_name=c_name,
            email=c_mail,
            role="COORDINATOR",
            club_id=None,
            is_active=True
        )
        coord.set_password(c_pass)
        db.session.add(coord)

    db.session.flush()

    # 3. Create 32 Clubs & 32 Club Admins (Distinct passwords: Club01@Bhc2026 ... Club32@Bhc2026)
    clubs_list = []
    for idx in range(1, 33):
        club_code = f"CLUB-{idx:02d}"
        club_name = f"Club {idx:02d}"
        category = CATEGORIES[(idx - 1) % len(CATEGORIES)]

        club = Club(
            club_code=club_code,
            name=club_name,
            category=category,
            description=f"Official extension club record for {club_name} at Bishop Heber College (Autonomous), Tiruchirappalli.",
            logo_url=f"/assets/clubs/club_{idx:02d}.png"
        )
        db.session.add(club)
        db.session.flush()
        clubs_list.append(club)

        # Create Club Admin for this specific club
        admin_email = f"club{idx:02d}.admin@bhc.edu.in"
        club_admin = User(
            full_name=f"Staff In-Charge ({club_name})",
            email=admin_email,
            role="CLUB_ADMIN",
            club_id=club.id,
            is_active=True
        )
        club_admin.set_password(f"Club{idx:02d}@Bhc2026")
        db.session.add(club_admin)

    db.session.flush()

    # 4. Seed Distinct Demo Students (20 Students per club = 640 Students Total)
    print("Generating 20 distinct dummy students per club across 32 clubs (640 total)...")
    for c_idx, club in enumerate(clubs_list):
        club_num = c_idx + 1
        for s_idx in range(1, 21):
            fn = FIRST_NAMES[(c_idx * 3 + s_idx) % len(FIRST_NAMES)]
            ln = LAST_NAMES[(c_idx * 2 + s_idx) % len(LAST_NAMES)]
            dept = DEPARTMENTS[(c_idx + s_idx) % len(DEPARTMENTS)]
            roll_no = f"2311{club_num:02d}{s_idx:03d}"
            shift = "Shift I" if s_idx % 2 != 0 else "Shift II"
            
            if s_idx % 4 == 0: year = "I Year"
            elif s_idx % 3 == 0: year = "II Year"
            elif s_idx % 2 == 0: year = "III Year"
            else: year = "PG Year"

            student = Student(
                club_id=club.id, # Strict Relationship
                roll_number=roll_no,
                student_name=f"{fn} {ln}",
                department=dept,
                shift=shift,
                year=year,
                email=f"demo_{roll_no.lower()}@bhc.edu.in",
                phone=f"98424{club_num:02d}{s_idx:03d}",
                status="ACTIVE"
            )
            db.session.add(student)
        
        db.session.flush()

        # REQUIREMENT 16: Seed 3 Programs/Events per club for ALL 32 CLUBS (Total 96 Programs)
        admin_user = User.query.filter_by(club_id=club.id, role='CLUB_ADMIN').first()
        
        for p_idx in range(1, 4):
            prog_title = f"{club.name} - {PROGRAM_NAMES[(c_idx + p_idx) % len(PROGRAM_NAMES)]}"
            is_completed = (p_idx <= 2)
            ev_date = date.today() - timedelta(days=(c_idx * 3 + p_idx * 7)) if is_completed else date.today() + timedelta(days=p_idx * 5)
            
            ev = Event(
                club_id=club.id, # Program belongs to club
                title=prog_title,
                description=f"Official extension program allocated by BHC Management to {club.name}.",
                banner_url="https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1000",
                event_date=ev_date,
                event_time="10:00 AM - 01:00 PM" if p_idx % 2 != 0 else "02:00 PM - 05:00 PM",
                venue="BHC Auditorium" if p_idx == 1 else ("Multipurpose Hall, BHC" if p_idx == 2 else "BHC Main Ground"),
                number_of_days=1,
                status="COMPLETED" if is_completed else "ALLOCATED"
            )
            db.session.add(ev)
            db.session.flush()

            if is_completed:
                session = AttendanceSession(
                    event_id=ev.id,
                    marked_by_user_id=admin_user.id if admin_user else super_admin.id,
                    session_date=datetime.utcnow() - timedelta(days=(c_idx * 3 + p_idx * 7)),
                    state="LOCKED"
                )
                db.session.add(session)
                db.session.flush()

                students_in_club = Student.query.filter_by(club_id=club.id).all()
                # Vary attendance rate realistically (65%, 72%, 78%, 83%, 88%, 91%, 95%)
                threshold_modulo = 3 + ((c_idx + p_idx) % 5)
                
                for idx_s, st in enumerate(students_in_club):
                    att_status = "PRESENT" if (idx_s + p_idx) % threshold_modulo != 0 else "ABSENT"
                    rec = AttendanceRecord(
                        session_id=session.id,
                        student_id=st.id,
                        status=att_status,
                        remarks="Verified by Staff In-Charge (Management Seed Record)",
                        marked_at=datetime.utcnow() - timedelta(days=(c_idx * 3 + p_idx * 7))
                    )
                    db.session.add(rec)

    # Log initial seed activity
    log = ActivityLog(
        user_id=super_admin.id,
        action="SYSTEM_INIT_PROGRAM_ALLOCATION",
        details="Seeded 32 Clubs, 32 Admins, 4 Coordinators, 1 Super Admin, 640 Students (20/club), and 96 Allocated Programs (3 per club) with attendance records."
    )
    db.session.add(log)

    db.session.commit()
    print("Database seeding completed successfully! 640 students and 96 allocated programs created.")
