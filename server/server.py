#!/usr/bin/env python3
"""
SiliconDrill Auth & Cloud-Sync API Server
Zero-dependency Python 3.13 + SQLite WAL service (~20 MB RAM).
Stores user accounts, persistent profiles, sessions, and synced learning workspaces.
Never persists user AI API keys (scrubbed server-side).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import signal
import sqlite3
import sys
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

HOST = os.environ.get("SILICONDRILL_HOST", "127.0.0.1")
PORT = int(os.environ.get("SILICONDRILL_PORT", "18089"))
DB_PATH = Path(os.environ.get("SILICONDRILL_DB", "/var/lib/silicondrill/silicondrill.db"))
MAX_BODY_BYTES = 3 * 1024 * 1024  # 3 MB
SESSION_TTL_DAYS = 30

DEFAULT_ORIGINS = [
    "https://victorica123.github.io",
    "https://ic-prep.160-236-110-90.sslip.io",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://localhost:5173",
]
ALLOWED_ORIGINS = {
    o.strip().rstrip("/")
    for o in os.environ.get("SILICONDRILL_ALLOWED_ORIGINS", ",".join(DEFAULT_ORIGINS)).split(",")
    if o.strip()
}

AVATAR_COLORS = [
    "#2557d6",
    "#0f766e",
    "#7c3aed",
    "#c2410c",
    "#be123c",
    "#1d4ed8",
    "#047857",
    "#0369a1",
]
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.\-\u4e00-\u9fff]{2,32}$")

DB_WRITE_LOCK = threading.Lock()
RATE_LOCK = threading.Lock()
AUTH_ATTEMPTS: dict[str, deque[float]] = defaultdict(deque)
AUTH_WINDOW_SEC = 300.0
AUTH_MAX_ATTEMPTS = 30


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().strftime("%Y-%m-%dT%H:%M:%SZ")


def default_workspace_dict() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "progress": {},
        "dailyLogs": {},
        "annotations": {},
        "aiChats": {},
        "aiConfig": {
            "providerPreset": "deepseek",
            "baseUrl": "https://api.deepseek.com/v1",
            "apiKey": "",
            "model": "deepseek-chat",
            "temperature": 0.4,
        },
        "settings": {
            "theme": "light",
            "dailyGoal": 20,
            "fontSize": "md",
        },
    }


def sanitize_workspace(ws: Any) -> dict[str, Any]:
    if not isinstance(ws, dict):
        return default_workspace_dict()
    clean = dict(ws)
    clean["schemaVersion"] = 1
    if not isinstance(clean.get("progress"), dict):
        clean["progress"] = {}
    if not isinstance(clean.get("dailyLogs"), dict):
        clean["dailyLogs"] = {}
    if not isinstance(clean.get("annotations"), dict):
        clean["annotations"] = {}
    if not isinstance(clean.get("aiChats"), dict):
        clean["aiChats"] = {}
    ai_cfg = clean.get("aiConfig")
    if isinstance(ai_cfg, dict):
        ai_cfg_clean = dict(ai_cfg)
        ai_cfg_clean["apiKey"] = ""  # Never persist user API key on server
        clean["aiConfig"] = ai_cfg_clean
    else:
        clean["aiConfig"] = default_workspace_dict()["aiConfig"]
    if not isinstance(clean.get("settings"), dict):
        clean["settings"] = default_workspace_dict()["settings"]
    return clean


def hash_password(password: str, salt_hex: str) -> str:
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=bytes.fromhex(salt_hex),
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return dk.hex()


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def open_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with DB_WRITE_LOCK:
        conn = open_db()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    username TEXT NOT NULL,
                    username_lower TEXT NOT NULL UNIQUE,
                    display_name TEXT NOT NULL,
                    target_role TEXT NOT NULL DEFAULT '',
                    bio TEXT NOT NULL DEFAULT '',
                    avatar_color TEXT NOT NULL,
                    password_salt TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    last_login_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    last_seen_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
                CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

                CREATE TABLE IF NOT EXISTS workspaces (
                    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                    data_json TEXT NOT NULL,
                    revision INTEGER NOT NULL DEFAULT 1,
                    updated_at TEXT NOT NULL
                );
                """
            )
            conn.commit()
        finally:
            conn.close()


def serialize_user(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "username": row["username"],
        "displayName": row["display_name"],
        "targetRole": row["target_role"],
        "bio": row["bio"],
        "avatarColor": row["avatar_color"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "lastLoginAt": row["last_login_at"],
        "isCloud": True,
    }


def check_rate_limit(ip: str) -> bool:
    now = time.monotonic()
    with RATE_LOCK:
        q = AUTH_ATTEMPTS[ip]
        while q and now - q[0] > AUTH_WINDOW_SEC:
            q.popleft()
        if len(q) >= AUTH_MAX_ATTEMPTS:
            return False
        q.append(now)
        # Keep dict bounded
        if len(AUTH_ATTEMPTS) > 2000:
            stale = [k for k, dq in AUTH_ATTEMPTS.items() if not dq or now - dq[-1] > AUTH_WINDOW_SEC]
            for k in stale:
                del AUTH_ATTEMPTS[k]
        return True


def create_session(conn: sqlite3.Connection, user_id: str) -> str:
    token = secrets.token_urlsafe(36)
    now = utc_now()
    expires = now + timedelta(days=SESSION_TTL_DAYS)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    exp_iso = expires.strftime("%Y-%m-%dT%H:%M:%SZ")
    conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now_iso,))
    conn.execute(
        "INSERT INTO sessions(token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)",
        (hash_token(token), user_id, now_iso, exp_iso, now_iso),
    )
    return token


def load_workspace_row(conn: sqlite3.Connection, user_id: str) -> tuple[dict[str, Any], int, str]:
    row = conn.execute(
        "SELECT data_json, revision, updated_at FROM workspaces WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if not row:
        ws = default_workspace_dict()
        return ws, 1, iso_now()
    try:
        parsed = json.loads(row["data_json"])
    except Exception:
        parsed = default_workspace_dict()
    return sanitize_workspace(parsed), int(row["revision"]), row["updated_at"]


class ApiHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        sys.stderr.write(f"[{ts}] {self.client_ip()} {fmt % args}\n")

    def client_ip(self) -> str:
        xff = self.headers.get("X-Forwarded-For", "")
        if xff:
            return xff.split(",")[0].strip()
        xri = self.headers.get("X-Real-IP", "")
        if xri:
            return xri.strip()
        return self.client_address[0] if self.client_address else "unknown"

    def cors_origin(self) -> str | None:
        origin = (self.headers.get("Origin") or "").strip().rstrip("/")
        if origin in ALLOWED_ORIGINS:
            return origin
        return None

    def send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        origin = self.cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
            self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> tuple[dict[str, Any] | None, str | None]:
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except ValueError:
            return None, "无效的 Content-Length"
        if length < 0 or length > MAX_BODY_BYTES:
            return None, "请求体过大（上限 3MB）"
        if length == 0:
            return {}, None
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            return None, "JSON 格式解析失败"
        if not isinstance(data, dict):
            return None, "请求体必须是 JSON 对象"
        return data, None

    def bearer_token(self) -> str | None:
        auth = self.headers.get("Authorization", "").strip()
        if auth.lower().startswith("bearer "):
            tok = auth[7:].strip()
            return tok or None
        return None

    def authenticate(self, conn: sqlite3.Connection) -> tuple[sqlite3.Row | None, str | None]:
        tok = self.bearer_token()
        if not tok:
            return None, None
        tok_hash = hash_token(tok)
        now_iso = iso_now()
        row = conn.execute(
            """
            SELECT u.*
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at >= ?
            """,
            (tok_hash, now_iso),
        ).fetchone()
        return row, tok_hash

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        origin = self.cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
            self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path == "/api/health":
            conn = open_db()
            try:
                cnt = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            finally:
                conn.close()
            self.send_json(
                200,
                {"ok": True, "service": "silicondrill-api", "version": "1.0.0", "users": int(cnt)},
            )
            return

        if path == "/api/auth/me":
            conn = open_db()
            try:
                user, _ = self.authenticate(conn)
                if not user:
                    self.send_json(401, {"ok": False, "error": "登录已过期，请重新登录"})
                    return
                ws, rev, updated_at = load_workspace_row(conn, user["id"])
                self.send_json(
                    200,
                    {
                        "ok": True,
                        "user": serialize_user(user),
                        "workspace": ws,
                        "revision": rev,
                        "updatedAt": updated_at,
                    },
                )
            finally:
                conn.close()
            return

        if path == "/api/workspace":
            conn = open_db()
            try:
                user, _ = self.authenticate(conn)
                if not user:
                    self.send_json(401, {"ok": False, "error": "未登录或会话已失效"})
                    return
                ws, rev, updated_at = load_workspace_row(conn, user["id"])
                self.send_json(
                    200,
                    {"ok": True, "workspace": ws, "revision": rev, "updatedAt": updated_at},
                )
            finally:
                conn.close()
            return

        self.send_json(404, {"ok": False, "error": "接口不存在"})

    def do_POST(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        body, err = self.read_json_body()
        if err or body is None:
            self.send_json(400, {"ok": False, "error": err or "请求无效"})
            return

        if path == "/api/auth/register":
            if not check_rate_limit(self.client_ip()):
                self.send_json(429, {"ok": False, "error": "操作过于频繁，请几分钟后再试"})
                return
            username = str(body.get("username", "")).strip()
            password = str(body.get("password", ""))
            display_name = str(body.get("displayName", "")).strip() or username
            target_role = str(body.get("targetRole", "")).strip()[:40]
            bio = str(body.get("bio", "")).strip()[:200]

            if not USERNAME_RE.match(username):
                self.send_json(
                    400,
                    {"ok": False, "error": "用户名需为 2-32 位中英文、数字、下划线或短横线"},
                )
                return
            if len(password) < 6 or len(password) > 128:
                self.send_json(400, {"ok": False, "error": "密码长度需为 6-128 位"})
                return
            if len(display_name) > 32:
                display_name = display_name[:32]

            now_iso = iso_now()
            uid = f"u_{uuid.uuid4().hex[:12]}"
            salt_hex = secrets.token_hex(16)
            pwd_hash = hash_password(password, salt_hex)

            with DB_WRITE_LOCK:
                conn = open_db()
                try:
                    exists = conn.execute(
                        "SELECT 1 FROM users WHERE username_lower = ?",
                        (username.lower(),),
                    ).fetchone()
                    if exists:
                        self.send_json(409, {"ok": False, "error": "该用户名已被注册，请直接登录或换一个"})
                        return
                    user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
                    avatar_color = AVATAR_COLORS[int(user_count) % len(AVATAR_COLORS)]

                    conn.execute(
                        """
                        INSERT INTO users(
                            id, username, username_lower, display_name, target_role, bio,
                            avatar_color, password_salt, password_hash,
                            created_at, updated_at, last_login_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            uid,
                            username,
                            username.lower(),
                            display_name,
                            target_role,
                            bio,
                            avatar_color,
                            salt_hex,
                            pwd_hash,
                            now_iso,
                            now_iso,
                            now_iso,
                        ),
                    )
                    init_ws = default_workspace_dict()
                    conn.execute(
                        "INSERT INTO workspaces(user_id, data_json, revision, updated_at) VALUES (?, ?, 1, ?)",
                        (uid, json.dumps(init_ws, ensure_ascii=False, separators=(",", ":")), now_iso),
                    )
                    token = create_session(conn, uid)
                    conn.commit()
                    user_row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
                finally:
                    conn.close()

            self.send_json(
                201,
                {
                    "ok": True,
                    "token": token,
                    "user": serialize_user(user_row),
                    "workspace": init_ws,
                    "revision": 1,
                    "updatedAt": now_iso,
                },
            )
            return

        if path == "/api/auth/login":
            if not check_rate_limit(self.client_ip()):
                self.send_json(429, {"ok": False, "error": "尝试次数过多，请几分钟后再试"})
                return
            username = str(body.get("username", "")).strip()
            password = str(body.get("password", ""))
            if not username or not password:
                self.send_json(400, {"ok": False, "error": "请输入用户名和密码"})
                return

            with DB_WRITE_LOCK:
                conn = open_db()
                try:
                    row = conn.execute(
                        "SELECT * FROM users WHERE username_lower = ?",
                        (username.lower(),),
                    ).fetchone()
                    if not row:
                        self.send_json(401, {"ok": False, "error": "用户名或密码错误"})
                        return
                    calc = hash_password(password, row["password_salt"])
                    if not hmac.compare_digest(calc, row["password_hash"]):
                        self.send_json(401, {"ok": False, "error": "用户名或密码错误"})
                        return
                    now_iso = iso_now()
                    conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now_iso, row["id"]))
                    token = create_session(conn, row["id"])
                    conn.commit()
                    refreshed = conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone()
                    ws, rev, updated_at = load_workspace_row(conn, row["id"])
                finally:
                    conn.close()

            self.send_json(
                200,
                {
                    "ok": True,
                    "token": token,
                    "user": serialize_user(refreshed),
                    "workspace": ws,
                    "revision": rev,
                    "updatedAt": updated_at,
                },
            )
            return

        if path == "/api/auth/logout":
            tok = self.bearer_token()
            if tok:
                with DB_WRITE_LOCK:
                    conn = open_db()
                    try:
                        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(tok),))
                        conn.commit()
                    finally:
                        conn.close()
            self.send_json(200, {"ok": True})
            return

        if path == "/api/auth/change-password":
            old_pwd = str(body.get("oldPassword", ""))
            new_pwd = str(body.get("newPassword", ""))
            if len(new_pwd) < 6 or len(new_pwd) > 128:
                self.send_json(400, {"ok": False, "error": "新密码长度需为 6-128 位"})
                return
            with DB_WRITE_LOCK:
                conn = open_db()
                try:
                    user, tok_hash = self.authenticate(conn)
                    if not user or not tok_hash:
                        self.send_json(401, {"ok": False, "error": "未登录或会话已失效"})
                        return
                    calc = hash_password(old_pwd, user["password_salt"])
                    if not hmac.compare_digest(calc, user["password_hash"]):
                        self.send_json(400, {"ok": False, "error": "原密码不正确"})
                        return
                    new_salt = secrets.token_hex(16)
                    new_hash = hash_password(new_pwd, new_salt)
                    now_iso = iso_now()
                    conn.execute(
                        "UPDATE users SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?",
                        (new_salt, new_hash, now_iso, user["id"]),
                    )
                    # Revoke other sessions while keeping current device logged in
                    conn.execute(
                        "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?",
                        (user["id"], tok_hash),
                    )
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(200, {"ok": True})
            return

        if path == "/api/workspace/sync":
            self._handle_save_workspace(body)
            return

        self.send_json(404, {"ok": False, "error": "接口不存在"})

    def do_PUT(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        body, err = self.read_json_body()
        if err or body is None:
            self.send_json(400, {"ok": False, "error": err or "请求无效"})
            return
        if path == "/api/workspace":
            self._handle_save_workspace(body)
            return
        self.send_json(404, {"ok": False, "error": "接口不存在"})

    def do_PATCH(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        body, err = self.read_json_body()
        if err or body is None:
            self.send_json(400, {"ok": False, "error": err or "请求无效"})
            return

        if path == "/api/profile":
            with DB_WRITE_LOCK:
                conn = open_db()
                try:
                    user, _ = self.authenticate(conn)
                    if not user:
                        self.send_json(401, {"ok": False, "error": "未登录或会话已失效"})
                        return
                    display_name = (
                        str(body["displayName"]).strip()[:32]
                        if "displayName" in body
                        else user["display_name"]
                    )
                    if not display_name:
                        self.send_json(400, {"ok": False, "error": "昵称不能为空"})
                        return
                    target_role = (
                        str(body["targetRole"]).strip()[:40]
                        if "targetRole" in body
                        else user["target_role"]
                    )
                    bio = str(body["bio"]).strip()[:200] if "bio" in body else user["bio"]
                    avatar_color = user["avatar_color"]
                    if "avatarColor" in body:
                        c = str(body["avatarColor"]).strip()
                        if HEX_COLOR_RE.match(c):
                            avatar_color = c
                    now_iso = iso_now()
                    conn.execute(
                        """
                        UPDATE users
                        SET display_name = ?, target_role = ?, bio = ?, avatar_color = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (display_name, target_role, bio, avatar_color, now_iso, user["id"]),
                    )
                    conn.commit()
                    updated = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
                finally:
                    conn.close()
            self.send_json(200, {"ok": True, "user": serialize_user(updated)})
            return

        self.send_json(404, {"ok": False, "error": "接口不存在"})

    def _handle_save_workspace(self, body: dict[str, Any]) -> None:
        ws_in = body.get("workspace")
        if not isinstance(ws_in, dict):
            self.send_json(400, {"ok": False, "error": "缺少 workspace 数据"})
            return
        clean = sanitize_workspace(ws_in)
        encoded = json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
        if len(encoded.encode("utf-8")) > MAX_BODY_BYTES:
            self.send_json(413, {"ok": False, "error": "工作区数据超过 3MB 上限"})
            return

        now_iso = iso_now()
        with DB_WRITE_LOCK:
            conn = open_db()
            try:
                user, _ = self.authenticate(conn)
                if not user:
                    self.send_json(401, {"ok": False, "error": "未登录或会话已失效"})
                    return
                row = conn.execute(
                    "SELECT revision FROM workspaces WHERE user_id = ?", (user["id"],)
                ).fetchone()
                if row:
                    new_rev = int(row["revision"]) + 1
                    conn.execute(
                        "UPDATE workspaces SET data_json = ?, revision = ?, updated_at = ? WHERE user_id = ?",
                        (encoded, new_rev, now_iso, user["id"]),
                    )
                else:
                    new_rev = 1
                    conn.execute(
                        "INSERT INTO workspaces(user_id, data_json, revision, updated_at) VALUES (?, ?, 1, ?)",
                        (user["id"], encoded, now_iso),
                    )
                conn.commit()
            finally:
                conn.close()

        self.send_json(200, {"ok": True, "revision": new_rev, "updatedAt": now_iso})


def main() -> None:
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), ApiHandler)
    server.daemon_threads = True

    def handle_sig(signum: int, _frame: Any) -> None:
        sys.stderr.write(f"Received signal {signum}, shutting down...\n")
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, handle_sig)
    signal.signal(signal.SIGINT, handle_sig)
    sys.stderr.write(f"SiliconDrill API listening on http://{HOST}:{PORT} (DB: {DB_PATH})\n")
    server.serve_forever()


if __name__ == "__main__":
    main()
