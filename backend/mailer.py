"""SMTP mailer (Gmail-friendly). Uses SSL on port 465 by default.

Falls back to a no-op log if credentials are missing — never crashes the app.
"""
import os
import smtplib
import ssl
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr

log = logging.getLogger("mailer")


def _cfg():
    raw_pwd = os.environ.get("MAIL_PASS", "")
    # Gmail App Passwords are usually shown with spaces, but the SMTP server
    # expects them without spaces.
    return {
        "host": os.environ.get("MAIL_HOST"),
        "port": int(os.environ.get("MAIL_PORT", "465")),
        "user": os.environ.get("MAIL_USER"),
        "pwd":  raw_pwd.replace(" ", ""),
        "from": os.environ.get("MAIL_FROM") or os.environ.get("MAIL_USER"),
    }


def is_configured() -> bool:
    c = _cfg()
    return bool(c["host"] and c["user"] and c["pwd"])


def send_email(to: str, subject: str, html: str, text: str | None = None) -> bool:
    c = _cfg()
    if not is_configured():
        log.warning("Mailer not configured; skipping email to %s", to)
        return False

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = c["from"]
    msg["To"] = to
    if text:
        msg.attach(MIMEText(text, "plain", "utf-8"))
    msg.attach(MIMEText(html, "html", "utf-8"))

    try:
        if c["port"] == 465:
            ctx = ssl.create_default_context()
            with smtplib.SMTP_SSL(c["host"], c["port"], context=ctx, timeout=15) as s:
                s.login(c["user"], c["pwd"])
                s.sendmail(c["user"], [to], msg.as_string())
        else:
            with smtplib.SMTP(c["host"], c["port"], timeout=15) as s:
                s.starttls(context=ssl.create_default_context())
                s.login(c["user"], c["pwd"])
                s.sendmail(c["user"], [to], msg.as_string())
        log.info("Email sent to %s subject=%s", to, subject)
        return True
    except Exception as e:
        log.exception("Email send failed: %s", e)
        return False


# ---- Templates -------------------------------------------------------------
def password_reset_email(name: str, reset_url: str) -> tuple[str, str, str]:
    subject = "Reset your Gitanjali Trade portal password"
    html = f"""\
<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px;background:#F9FAFB;color:#111827">
  <div style="background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:32px">
    <div style="font-weight:600;font-size:18px;letter-spacing:-.01em;margin-bottom:24px">Gitanjali Trade · Financial Portal</div>
    <h1 style="font-size:22px;margin:0 0 8px;letter-spacing:-.02em">Reset your password</h1>
    <p style="color:#6B7280;line-height:1.55;margin:0 0 24px">
      Hi {name or 'there'}, we received a request to reset the password for your portal account.
      This link is valid for <b>30 minutes</b> and can be used only once.
    </p>
    <a href="{reset_url}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:500">
      Reset password
    </a>
    <p style="color:#6B7280;font-size:12px;margin-top:24px;border-top:1px solid #E5E7EB;padding-top:16px">
      If you didn't request this, ignore this email — your password will stay the same.<br/>
      For security, never share this link with anyone.
    </p>
  </div>
</div>"""
    text = f"Reset your Gitanjali Trade portal password\n\nOpen this link within 30 minutes:\n{reset_url}\n\nIf you didn't request this, ignore this email."
    return subject, html, text


def two_fa_enabled_email(name: str) -> tuple[str, str, str]:
    subject = "Two-factor authentication enabled"
    html = f"""\
<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px;background:#F9FAFB;color:#111827">
  <div style="background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px">Two-factor authentication is now on</h1>
    <p style="color:#6B7280;line-height:1.55">Hi {name or 'there'}, 2FA was enabled on your Gitanjali Trade portal account. From now on, you'll need a code from your authenticator app to sign in.</p>
    <p style="color:#6B7280;font-size:12px;border-top:1px solid #E5E7EB;padding-top:16px;margin-top:24px">Didn't do this? Reply to this email immediately or contact your administrator.</p>
  </div>
</div>"""
    text = f"2FA enabled on your Gitanjali Trade account. If this wasn't you, contact your administrator immediately."
    return subject, html, text
