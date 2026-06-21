"""2FA TOTP helpers."""
import io
import base64
import os
import pyotp
import qrcode


def generate_secret() -> str:
    return pyotp.random_base32()


def otpauth_uri(secret: str, email: str) -> str:
    issuer = os.environ.get("TOTP_ISSUER", "Gitanjali Trade Portal")
    return pyotp.TOTP(secret).provisioning_uri(name=email, issuer_name=issuer)


def qr_png_base64(uri: str) -> str:
    img = qrcode.make(uri)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def verify_code(secret: str, code: str) -> bool:
    if not secret or not code:
        return False
    return pyotp.TOTP(secret).verify(code.strip(), valid_window=1)
