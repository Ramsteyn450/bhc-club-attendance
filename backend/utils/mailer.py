import json
import os
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage


def _send_via_resend(to_email, subject, html_body, text_body):
    api_key = (os.environ.get('RESEND_API_KEY') or '').strip()
    if not api_key:
        return False, 'RESEND_API_KEY not configured'

    sender = (os.environ.get('SENDER_EMAIL') or 'onboarding@resend.dev').strip()
    payload = json.dumps({
        'from': f'BHC Club ERP <{sender}>',
        'to': [to_email],
        'subject': subject,
        'html': html_body,
        'text': text_body,
    }).encode('utf-8')

    req = urllib.request.Request(
        'https://api.resend.com/emails',
        data=payload,
        headers={
            'Authorization': f'Bearer {api_key}',
            'Content-Type': 'application/json',
            'User-Agent': 'bhc-club-attendance/1.0',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            if 200 <= resp.status < 300:
                return True, None
            return False, f'Resend HTTP {resp.status}'
    except urllib.error.HTTPError as e:
        err_body = e.read().decode('utf-8', 'ignore')
        return False, f'Resend HTTP {e.code}: {err_body}'
    except Exception as e:
        return False, str(e)


def _send_via_brevo(to_email, subject, html_body, text_body):
    api_key = (os.environ.get('BREVO_API_KEY') or '').strip()
    if not api_key:
        return False, 'BREVO_API_KEY not configured'

    sender_email = (os.environ.get('SENDER_EMAIL') or os.environ.get('SMTP_EMAIL') or 'rr4325812@gmail.com').strip()
    payload = json.dumps({
        'sender': {'name': 'BHC Club Attendance ERP', 'email': sender_email},
        'to': [{'email': to_email}],
        'subject': subject,
        'htmlContent': html_body,
        'textContent': text_body,
    }).encode('utf-8')

    req = urllib.request.Request(
        'https://api.brevo.com/v3/smtp/email',
        data=payload,
        headers={
            'api-key': api_key,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            if 200 <= resp.status < 300:
                return True, None
            return False, f'Brevo HTTP {resp.status}'
    except urllib.error.HTTPError as e:
        err_body = e.read().decode('utf-8', 'ignore')
        return False, f'Brevo HTTP {e.code}: {err_body}'
    except Exception as e:
        return False, str(e)


def _send_via_smtp(to_email, subject, html_body, text_body):
    smtp_email = (os.environ.get('SMTP_EMAIL') or '').strip()
    smtp_password = (os.environ.get('SMTP_PASSWORD') or '').strip()
    if not smtp_email or not smtp_password:
        return False, 'SMTP credentials not configured'

    smtp_host = (os.environ.get('SMTP_HOST') or 'smtp.gmail.com').strip()
    smtp_port = int(os.environ.get('SMTP_PORT') or 465)

    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = f'BHC Club ERP <{smtp_email}>'
    msg['To'] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype='html')

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=8) as server:
                server.login(smtp_email, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=8) as server:
                server.starttls()
                server.login(smtp_email, smtp_password)
                server.send_message(msg)
        return True, None
    except Exception as e:
        return False, str(e)


def is_email_provider_configured():
    """Return True if an HTTPS email API key or SMTP credential is configured."""
    return bool(
        (os.environ.get('RESEND_API_KEY') or '').strip()
        or (os.environ.get('BREVO_API_KEY') or '').strip()
        or (
            (os.environ.get('SMTP_EMAIL') or '').strip()
            and (os.environ.get('SMTP_PASSWORD') or '').strip()
        )
    )


def send_email(to_email, subject, html_body, text_body):
    """Send email via HTTPS REST providers (Render-compatible) or local SMTP."""
    if (os.environ.get('BREVO_API_KEY') or '').strip():
        ok, err = _send_via_brevo(to_email, subject, html_body, text_body)
        if ok:
            return True, 'brevo', None
        print('[MAILER BREVO ERROR]:', err)

    if (os.environ.get('RESEND_API_KEY') or '').strip():
        ok, err = _send_via_resend(to_email, subject, html_body, text_body)
        if ok:
            return True, 'resend', None
        print('[MAILER RESEND ERROR]:', err)

    if (os.environ.get('SMTP_EMAIL') or '').strip() and (os.environ.get('SMTP_PASSWORD') or '').strip():
        ok, err = _send_via_smtp(to_email, subject, html_body, text_body)
        if ok:
            return True, 'smtp', None
        print('[MAILER SMTP ERROR]:', err)

    return False, None, 'No working email provider configured'
