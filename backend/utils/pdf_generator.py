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

# 2. OFFICIAL BHC OD RECOMMENDATION PDF — PRESENT STUDENTS ONLY (BHC OFFICIAL SLIP FORMAT)
def generate_official_od_pdf(event, club, attendance_records):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=32, bottomMargin=32)
    story = []
    st = get_base_styles()

    logo = get_logo_path()
    if logo:
        try:
            img = Image(logo, width=0.75*inch, height=0.75*inch)
            img.hAlign = 'CENTER'
            story.append(img)
            story.append(Spacer(1, 4))
        except Exception:
            pass

    college_sub = ParagraphStyle(
        'BHCCollegeSub',
        parent=st['styles']['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=11,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#334155')
    )
    od_title_style = ParagraphStyle(
        'BHCODTitle',
        parent=st['styles']['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=15,
        alignment=TA_CENTER,
        textColor=colors.black
    )
    od_sub_style = ParagraphStyle(
        'BHCODSub',
        parent=st['styles']['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        alignment=TA_CENTER,
        textColor=colors.black
    )
    form_label = ParagraphStyle(
        'BHCFormLabel',
        parent=st['styles']['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9.5,
        leading=12,
        textColor=colors.black
    )
    form_value = ParagraphStyle(
        'BHCFormValue',
        parent=st['styles']['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=12,
        textColor=colors.black
    )
    grid_header = ParagraphStyle(
        'BHCGridHeader',
        parent=st['styles']['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=11,
        alignment=TA_CENTER,
        textColor=colors.black
    )
    grid_header_left = ParagraphStyle(
        'BHCGridHeaderLeft',
        parent=grid_header,
        alignment=TA_LEFT
    )
    grid_cell = ParagraphStyle(
        'BHCGridCell',
        parent=st['styles']['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=11,
        textColor=colors.black
    )
    grid_cell_center = ParagraphStyle(
        'BHCGridCellCenter',
        parent=grid_cell,
        alignment=TA_CENTER
    )

    story.append(Paragraph("BISHOP HEBER COLLEGE (AUTONOMOUS), TIRUCHIRAPPALLI - 620 017", college_sub))
    story.append(Spacer(1, 3))
    story.append(Paragraph("<u>ATTENDANCE RECOMMENDATION / OD REQUEST</u>", od_title_style))
    story.append(Paragraph("(AIDED / SELF-FINANCED)", od_sub_style))
    story.append(Spacer(1, 10))

    ev_day = event.event_date.strftime('%A') if hasattr(event.event_date, 'strftime') else 'Monday'
    ev_date_str = event.event_date.strftime('%d-%m-%Y') if hasattr(event.event_date, 'strftime') else str(event.event_date)
    club_name = club.name if club else f"Club {event.club_id}"
    num_days = str(event.number_of_days or 1)

    # Lined metadata block matching the official paper format (7.27 in total width)
    row_club = Table(
        [[Paragraph("Name of the Club", form_label), Paragraph(":", form_label), Paragraph(club_name, form_value)]],
        colWidths=[1.35*inch, 0.15*inch, 5.77*inch]
    )
    row_club.setStyle(TableStyle([
        ('LINEBELOW', (2, 0), (2, 0), 0.75, colors.black),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 2),
    ]))
    story.append(row_club)
    story.append(Spacer(1, 4))

    row_date_day = Table(
        [[
            Paragraph("Date", form_label),
            Paragraph(":", form_label),
            Paragraph(ev_date_str, form_value),
            Paragraph("", form_value),
            Paragraph("Day :", form_label),
            Paragraph(ev_day, form_value),
        ]],
        colWidths=[1.35*inch, 0.15*inch, 2.57*inch, 0.30*inch, 0.50*inch, 2.40*inch]
    )
    row_date_day.setStyle(TableStyle([
        ('LINEBELOW', (2, 0), (2, 0), 0.75, colors.black),
        ('LINEBELOW', (5, 0), (5, 0), 0.75, colors.black),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 2),
    ]))
    story.append(row_date_day)
    story.append(Spacer(1, 4))

    row_days = Table(
        [[Paragraph("No. of. Days", form_label), Paragraph(":", form_label), Paragraph(num_days, form_value), Paragraph("", form_value)]],
        colWidths=[1.35*inch, 0.15*inch, 2.57*inch, 3.20*inch]
    )
    row_days.setStyle(TableStyle([
        ('LINEBELOW', (2, 0), (2, 0), 0.75, colors.black),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 2),
    ]))
    story.append(row_days)
    story.append(Spacer(1, 4))

    row_prog = Table(
        [[Paragraph("Programme", form_label), Paragraph(":", form_label), Paragraph(event.title or '', form_value)]],
        colWidths=[1.35*inch, 0.15*inch, 5.77*inch]
    )
    row_prog.setStyle(TableStyle([
        ('LINEBELOW', (2, 0), (2, 0), 0.75, colors.black),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 2),
    ]))
    story.append(row_prog)
    story.append(Spacer(1, 8))
    story.append(HRFlowable(width="100%", thickness=0.75, color=colors.black, spaceAfter=10))

    # PRESENT STUDENTS ONLY — 5 Columns: S. No | Roll No | Name of the Student | Department | Shift
    present_only = [r for r in attendance_records if r.get('status') == 'PRESENT']

    table_data = [[
        Paragraph("S. No", grid_header),
        Paragraph("Roll No", grid_header),
        Paragraph("Name of the Student", grid_header_left),
        Paragraph("Department", grid_header_left),
        Paragraph("Shift", grid_header),
    ]]

    total_rows = max(10, len(present_only))
    for idx in range(total_rows):
        if idx < len(present_only):
            att = present_only[idx]
            table_data.append([
                Paragraph(str(idx + 1), grid_cell_center),
                Paragraph(att.get('roll_number', ''), grid_cell_center),
                Paragraph(att.get('student_name', ''), grid_cell),
                Paragraph(att.get('department', ''), grid_cell),
                Paragraph(att.get('shift', 'Shift I'), grid_cell_center),
            ])
        else:
            table_data.append([
                Paragraph(str(idx + 1), grid_cell_center),
                Paragraph("", grid_cell_center),
                Paragraph("", grid_cell),
                Paragraph("", grid_cell),
                Paragraph("", grid_cell_center),
            ])

    st_table = Table(table_data, colWidths=[0.55*inch, 1.25*inch, 2.55*inch, 2.02*inch, 0.90*inch], repeatRows=1)
    st_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
        ('GRID', (0, 0), (-1, -1), 0.75, colors.black),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]))
    story.append(st_table)
    story.append(Spacer(1, 36))

    # Bottom Signature Row: Coordinator I (left) and Coordinator II (right)
    sig_left = ParagraphStyle('SigLeft', parent=form_label, alignment=TA_LEFT)
    sig_right = ParagraphStyle('SigRight', parent=form_label, alignment=TA_RIGHT)
    sig_table = Table(
        [[Paragraph("Coordinator I", sig_left), Paragraph("Coordinator II", sig_right)]],
        colWidths=[3.63*inch, 3.64*inch]
    )
    sig_table.setStyle(TableStyle([
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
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
