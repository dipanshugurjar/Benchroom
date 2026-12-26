"""Password-reset email delivery.

Mirrors the mail provider the TypeScript app used, with the same two options:

 - **Resend** (``RESEND_API_KEY``) over its HTTPS API.
 - **Any SMTP server** (``SMTP_URL``, ``smtp://`` or ``smtps://``).

``EMAIL_FROM`` supplies the From address for either provider. Nothing here is
required: with no provider configured the reset flow still works, and the way it
degrades is decided by the caller in :mod:`benchroom.api.routers.auth`.
"""

from __future__ import annotations

import os
import smtplib
from email.message import EmailMessage
from urllib.parse import unquote, urlsplit

import httpx

RESEND_ENDPOINT = "https://api.resend.com/emails"
DEFAULT_FROM = "Benchroom <no-reply@benchroom.in>"

SUBJECT = "Reset your Benchroom password"
_HEADING = "Reset your Benchroom password"
_LEAD = (
    "Someone asked to reset the password for this Benchroom account. "
    "If that was you, open the link below. It expires in one hour."
)
_FOOT = (
    "If you did not ask for this, you can ignore this message — your password "
    "has not changed."
)


def _env(name: str) -> str:
    return (os.environ.get(name) or "").strip()


def _resend_key() -> str:
    return _env("RESEND_API_KEY")


def _smtp_url() -> str:
    return _env("SMTP_URL")


def _from_address() -> str:
    return _env("EMAIL_FROM") or DEFAULT_FROM


def mail_configured() -> bool:
    """True when this deployment can attempt to deliver mail."""
    return bool(_resend_key() or _smtp_url())


def _text_body(link: str) -> str:
    return f"{_HEADING}\n\n{_LEAD}\n\n{link}\n\n{_FOOT}\n"


def _html_body(link: str) -> str:
    return (
        "<div style=\"font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.6\">"
        f"<h1 style=\"font-size:1.1rem\">{_HEADING}</h1>"
        f"<p>{_LEAD}</p>"
        f"<p><a href=\"{link}\">{link}</a></p>"
        f"<p style=\"color:#6f6f78\">{_FOOT}</p>"
        "</div>"
    )


def _send_via_resend(api_key: str, to: str, link: str) -> bool:
    response = httpx.post(
        RESEND_ENDPOINT,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "from": _from_address(),
            "to": [to],
            "subject": SUBJECT,
            "text": _text_body(link),
            "html": _html_body(link),
        },
        timeout=15.0,
    )
    if response.status_code >= 400:
        print(f"[benchroom] resend rejected the reset email: {response.status_code} {response.text[:200]}")
        return False
    return True


def _send_via_smtp(url: str, to: str, link: str) -> bool:
    parsed = urlsplit(url if "://" in url else f"smtp://{url}")
    host = parsed.hostname
    if not host:
        print("[benchroom] SMTP_URL has no host; cannot deliver the reset email.")
        return False
    port = parsed.port or (465 if parsed.scheme == "smtps" else 587)
    username = unquote(parsed.username) if parsed.username else None
    password = unquote(parsed.password) if parsed.password else None

    message = EmailMessage()
    message["From"] = _from_address()
    message["To"] = to
    message["Subject"] = SUBJECT
    message.set_content(_text_body(link))
    message.add_alternative(_html_body(link), subtype="html")

    if parsed.scheme == "smtps":
        with smtplib.SMTP_SSL(host, port, timeout=15.0) as server:
            if username:
                server.login(username, password or "")
            server.send_message(message)
        return True

    with smtplib.SMTP(host, port, timeout=15.0) as server:
        try:
            server.starttls()
        except smtplib.SMTPException:
            # Some relays accept plaintext on trusted networks; carry on.
            pass
        if username:
            server.login(username, password or "")
        server.send_message(message)
    return True


def send_reset_email(to: str, link: str) -> bool:
    """Attempt one delivery. Returns False so the caller can degrade honestly."""
    api_key = _resend_key()
    if api_key:
        try:
            return _send_via_resend(api_key, to, link)
        except Exception as err:  # noqa: BLE001
            print(f"[benchroom] reset email via Resend failed: {err}")
            return False

    url = _smtp_url()
    if url:
        try:
            return _send_via_smtp(url, to, link)
        except Exception as err:  # noqa: BLE001
            print(f"[benchroom] reset email via SMTP failed: {err}")
            return False

    return False
