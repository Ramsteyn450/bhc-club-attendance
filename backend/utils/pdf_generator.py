import os
import io
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT

def get_logo_path():
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    frontend_logo = os.path.join(base_dir, 'frontend', 'public', 'bhc_official_logo.png')
    if os.path.exists(frontend_logo):
        return frontend_logo
    dist_logo = os.path.join(base_dir, 'frontend', 'dist', 'bhc_official_logo.png')
    if os.path.exists(dist_logo):
        return dist_logo
    return None

def get_base_styles():
    styles = getSampleStyleSheet()
    NAVY = colors.HexColor('#0B192E')
    DARK_GRAY = colors.HexColor('#1E293B')

    deanery_style = ParagraphStyle(
        'BHCDeanery',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=12,
        alignment=TA_CENTER,
        textColor=NAVY
    )

    title_style = ParagraphStyle(
        'BHCTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=16,
        alignment=TA_CENTER,
        textColor=NAVY
    )

    doc_name_style = ParagraphStyle(
        'BHCDocName',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=14,
        alignment=TA_CENTER,
        textColor=NAVY,
        spaceAfter=8
    )

    body_bold = ParagraphStyle(
        'BHCBodyBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=11,
        textColor=DARK_GRAY
    )

    body_regular = ParagraphStyle(
        'BHCBodyRegular',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=11,
        textColor=DARK_GRAY
    )

    table_header_style = ParagraphStyle(
        'BHCTableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        alignment=TA_CENTER,
        textColor=colors.white
    )

    table_cell_style = ParagraphStyle(
        'BHCTableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=10,
        textColor=DARK_GRAY
    )

    table_cell_center = ParagraphStyle(
        'BHCTableCellCenter',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=10,
        alignment=TA_CENTER,
        textColor=DARK_GRAY
    )

    return {
        'NAVY': NAVY,
        'DARK_GRAY': DARK_GRAY,
        'styles': styles,
        'deanery': deanery_style,
        'title': title_style,
        'doc_name': doc_name_style,
        'body_bold': body_bold,
        'body_regular': body_regular,
        'table_header': table_header_style,
        'table_cell': table_cell_style,
        'table_cell_center': table_cell_center
    }

# 1. DEDICATED ATTENDANCE SHEET PDF (2 SIGNATURE BLOCKS)
def generate_attendance_sheet_pdf(event, club, attendance_records):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    story = []
    st = get_base_styles()

    logo = get_logo_path()
    if logo:
        try:
            story.append(Image(logo, width=0.85*inch, height=0.85*inch))
            story.append(Spacer(1, 4))
        except Exception:
            pass

    story.append(Paragraph("<b>BISHOP HEBER COLLEGE (AUTONOMOUS)</b>", st['title']))
    story.append(Spacer(1, 2))
    story.append(Paragraph(f"<b>CLUB ATTENDANCE SESSION SHEET — {club.name.upper()}</b>", st['doc_name']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=st['NAVY'], spaceAfter=10))

    meta_data = [
        [Paragraph("<b>Club Name:</b>", st['body_bold']), Paragraph(f"{club.name} ({club.club_code})", st['body_regular']), Paragraph("<b>Date:</b>", st['body_bold']), Paragraph(str(event.event_date), st['body_regular'])],
        [Paragraph("<b>Program Title:</b>", st['body_bold']), Paragraph(event.title, st['body_regular']), Paragraph("<b>Timing:</b>", st['body_bold']), Paragraph(event.event_time, st['body_regular'])],
        [Paragraph("<b>Venue:</b>", st['body_bold']), Paragraph(event.venue, st['body_regular']), Paragraph("<b>Duration:</b>", st['body_bold']), Paragraph(f"{event.number_of_days} Day/s", st['body_regular'])]
    ]
    meta_table = Table(meta_data, colWidths=[1.4*inch, 2.6*inch, 1.2*inch, 2.0*inch])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, st['NAVY']),
        ('PADDING', (0,0), (-1,-1), 4),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0'))
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 10))

    headers = ["S.No", "Roll Number", "Name of the Student", "Department", "Shift", "Status", "Signature"]
    table_data = [[Paragraph(h, st['table_header']) for h in headers]]
    present_count = 0

    for idx, att in enumerate(attendance_records, start=1):
        status_val = att.get('status', 'ABSENT')
        if status_val == 'PRESENT': present_count += 1
        status_text = f"<font color='green'><b>PRESENT</b></font>" if status_val == 'PRESENT' else f"<font color='red'>ABSENT</font>"

        table_data.append([
            Paragraph(str(idx), st['table_cell_center']),
            Paragraph(att.get('roll_number', ''), st['table_cell_center']),
            Paragraph(att.get('student_name', ''), st['table_cell']),
            Paragraph(att.get('department', ''), st['table_cell']),
            Paragraph(att.get('shift', 'Shift I'), st['table_cell_center']),
            Paragraph(status_text, st['table_cell_center']),
            Paragraph("", st['table_cell'])
        ])

    st_table = Table(table_data, colWidths=[0.4*inch, 1.2*inch, 2.3*inch, 1.6*inch, 0.7*inch, 0.8*inch, 0.9*inch])
    st_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), st['NAVY']),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0,0), (-1,-1), 4),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')])
    ]))
    story.append(st_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph(f"<b>Session Summary: Present: {present_count} / Total: {len(attendance_records)}</b>", st['body_bold']))
    story.append(Spacer(1, 20))

    sig_data = [
        [Paragraph("<b>STAFF IN-CHARGE</b><br/><font size=7 color='#666'>(Club Admin Signature)</font>", st['table_cell_center']), Paragraph("<b>CLUB COORDINATOR</b><br/><font size=7 color='#666'>(Deanery Verification)</font>", st['table_cell_center'])],
        [Paragraph("<br/><br/>Signature: ______________", st['table_cell_center']), Paragraph("<br/><br/>Signature: ______________", st['table_cell_center'])],
        [Paragraph("Date: ______________", st['table_cell_center']), Paragraph("Date: ______________", st['table_cell_center'])]
    ]
    sig_table = Table(sig_data, colWidths=[3.8*inch, 3.8*inch])
    sig_table.setStyle(TableStyle([
        ('BOX', (0,0), (-1,-1), 1, st['NAVY']),
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#F1F5F9')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0,0), (-1,-1), 6)
    ]))
    story.append(sig_table)

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes

# 2. OFFICIAL BHC OD RECOMMENDATION PDF — STRICTLY PRESENT STUDENTS ONLY (4 SIGNATURE BLOCKS)
def generate_official_od_pdf(event, club, attendance_records):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    story = []
    st = get_base_styles()

    logo = get_logo_path()
    if logo:
        try:
            story.append(Image(logo, width=0.85*inch, height=0.85*inch))
            story.append(Spacer(1, 4))
        except Exception:
            pass

    story.append(Paragraph("<b>DEANERY OF EXTENSION ACTIVITIES</b>", st['deanery']))
    story.append(Spacer(1, 2))
    story.append(Paragraph("<b>BISHOP HEBER COLLEGE (AUTONOMOUS)</b>", st['title']))
    story.append(Spacer(1, 2))
    
    header_sub = "<font size=8 color='#555555'>Nationally Reaccredited at the A++ Grade by NAAC with the CGPA of 3.69 out of 4<br/>Tiruchirappalli – 620 017, Tamil Nadu, India</font>"
    story.append(Paragraph(header_sub, ParagraphStyle('Sub', parent=st['styles']['Normal'], alignment=TA_CENTER)))
    story.append(Spacer(1, 4))
    story.append(HRFlowable(width="100%", thickness=1.5, color=st['NAVY'], spaceAfter=8))
    
    story.append(Paragraph("ATTENDANCE RECOMMENDATION / OD REQUEST", st['doc_name']))

    ev_day = event.event_date.strftime('%A') if hasattr(event.event_date, 'strftime') else 'Monday'
    ev_date_str = event.event_date.strftime('%d-%m-%Y') if hasattr(event.event_date, 'strftime') else str(event.event_date)

    meta_data = [
        [Paragraph("<b>Name of the Club:</b>", st['body_bold']), Paragraph(f"{club.name} ({club.club_code})", st['body_regular']), Paragraph("<b>Date of Event:</b>", st['body_bold']), Paragraph(ev_date_str, st['body_regular'])],
        [Paragraph("<b>Programme / Event Title:</b>", st['body_bold']), Paragraph(event.title, st['body_regular']), Paragraph("<b>Day & No. of Days:</b>", st['body_bold']), Paragraph(f"{ev_day} ({event.number_of_days or 1} Day/s)", st['body_regular'])],
        [Paragraph("<b>Venue:</b>", st['body_bold']), Paragraph(event.venue, st['body_regular']), Paragraph("<b>Timing:</b>", st['body_bold']), Paragraph(event.event_time or '10:00 AM - 01:00 PM', st['body_regular'])]
    ]
    meta_table = Table(meta_data, colWidths=[1.4*inch, 2.6*inch, 1.2*inch, 2.0*inch])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, st['NAVY']),
        ('PADDING', (0,0), (-1,-1), 4),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0'))
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # REQUIREMENT 1 & 2: STRICTLY PRESENT STUDENTS ONLY
    present_only = [r for r in attendance_records if r.get('status') == 'PRESENT']

    headers = ["S.No", "Roll No", "Name of the Student", "Department", "Shift", "Status"]
    table_data = [[Paragraph(h, st['table_header']) for h in headers]]

    if len(present_only) == 0:
        table_data.append([
            Paragraph("1", st['table_cell_center']),
            Paragraph("-", st['table_cell_center']),
            Paragraph("No students marked Present for this program.", st['table_cell']),
            Paragraph("-", st['table_cell']),
            Paragraph("-", st['table_cell_center']),
            Paragraph("<font color='red'>N/A</font>", st['table_cell_center'])
        ])
    else:
        for idx, att in enumerate(present_only, start=1):
            table_data.append([
                Paragraph(str(idx), st['table_cell_center']),
                Paragraph(att.get('roll_number', ''), st['table_cell_center']),
                Paragraph(att.get('student_name', ''), st['table_cell']),
                Paragraph(att.get('department', ''), st['table_cell']),
                Paragraph(att.get('shift', 'Shift I'), st['table_cell_center']),
                Paragraph("<font color='green'><b>PRESENT</b></font>", st['table_cell_center'])
            ])

    st_table = Table(table_data, colWidths=[0.4*inch, 1.3*inch, 2.7*inch, 1.8*inch, 0.8*inch, 0.9*inch])
    st_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), st['NAVY']),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0,0), (-1,-1), 3.5),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')])
    ]))
    story.append(st_table)
    story.append(Spacer(1, 8))

    story.append(Paragraph(f"<b>Total Recommended Present Students: {len(present_only)} / {len(attendance_records)} (Absent and Unmarked students strictly excluded)</b>", st['body_bold']))
    story.append(Spacer(1, 16))

    # 4 SIGNATURE BLOCKS FOR OFFICIAL OD RECOMMENDATION
    sig_headers = [
        Paragraph("<b>COORDINATOR I</b><br/><font size=7 color='#666'>(Staff In-Charge)</font>", st['table_cell_center']),
        Paragraph("<b>COORDINATOR II</b><br/><font size=7 color='#666'>(Overall Club Coordinator)</font>", st['table_cell_center']),
        Paragraph("<b>DEAN</b><br/><font size=7 color='#666'>(Extension Activities)</font>", st['table_cell_center']),
        Paragraph("<b>VICE PRINCIPAL</b><br/><font size=7 color='#666'>(Bishop Heber College)</font>", st['table_cell_center'])
    ]
    sig_rows = [
        sig_headers,
        [Paragraph("<br/><br/>Signature: ______________", st['table_cell_center']) for _ in range(4)],
        [Paragraph("Date: ______________", st['table_cell_center']) for _ in range(4)]
    ]
    sig_table = Table(sig_rows, colWidths=[1.9*inch, 1.9*inch, 1.9*inch, 1.9*inch])
    sig_table.setStyle(TableStyle([
        ('BOX', (0,0), (-1,-1), 1, st['NAVY']),
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#F1F5F9')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0,0), (-1,-1), 5)
    ]))
    story.append(sig_table)

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes

# Backward compatibility alias
generate_bhc_od_pdf = generate_official_od_pdf

# 3. ANALYTICS REPORT PDF GENERATOR
def generate_analytics_pdf(analytics_data, report_title="Institutional Club Analytics Report"):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    story = []
    st = get_base_styles()

    logo = get_logo_path()
    if logo:
        try:
            story.append(Image(logo, width=0.85*inch, height=0.85*inch))
            story.append(Spacer(1, 4))
        except Exception:
            pass

    story.append(Paragraph("<b>BISHOP HEBER COLLEGE (AUTONOMOUS)</b>", st['title']))
    story.append(Spacer(1, 2))
    story.append(Paragraph(f"<b>{report_title.upper()}</b>", st['doc_name']))
    story.append(HRFlowable(width="100%", thickness=1.5, color=st['NAVY'], spaceAfter=10))

    headers = ["Club Code", "Club Name", "Category", "Staff In-Charge", "Members", "Programs", "Attendance Rate"]
    table_data = [[Paragraph(h, st['table_header']) for h in headers]]

    total_m_all = 0
    total_e_all = 0
    for item in analytics_data:
        rate = f"{item.get('overall_attendance_percentage', 0)}%"
        total_m_all += item.get('total_members', 0)
        total_e_all += item.get('total_events', 0)
        table_data.append([
            Paragraph(item.get('club_code', ''), st['table_cell_center']),
            Paragraph(item.get('club_name', ''), st['table_cell']),
            Paragraph(item.get('category', ''), st['table_cell']),
            Paragraph(item.get('admin_name', ''), st['table_cell']),
            Paragraph(str(item.get('total_members', 0)), st['table_cell_center']),
            Paragraph(str(item.get('total_events', 0)), st['table_cell_center']),
            Paragraph(rate, st['table_cell_center'])
        ])

    ana_table = Table(table_data, colWidths=[0.9*inch, 1.8*inch, 1.4*inch, 1.8*inch, 0.65*inch, 0.65*inch, 0.75*inch])
    ana_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), st['NAVY']),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0,0), (-1,-1), 4),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')])
    ]))
    story.append(ana_table)
    story.append(Spacer(1, 10))

    summary_text = f"<b>Report Summary: Total Clubs: {len(analytics_data)} | Total Enrolled Members: {total_m_all} | Total Programs Tracked: {total_e_all}</b>"
    story.append(Paragraph(summary_text, st['body_bold']))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
