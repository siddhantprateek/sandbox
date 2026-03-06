import sqlite3
import uuid
import os

DB_PATH = os.environ.get("DB_PATH", "claudesdk/claudesdk.db")

def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn

def init_db():
    conn = get_db()
    conn.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL
        )
    ''')
    conn.execute('''
        CREATE TABLE IF NOT EXISTS workspaces (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )
    ''')
    conn.commit()
    conn.close()

def create_user(name: str, email: str) -> str:
    conn = get_db()
    try:
        user_id = str(uuid.uuid4())
        conn.execute("INSERT INTO users (id, name, email) VALUES (?, ?, ?)", (user_id, name, email))
        conn.commit()
        return user_id
    except sqlite3.IntegrityError:
        cursor = conn.execute("SELECT id FROM users WHERE email = ?", (email,))
        row = cursor.fetchone()
        return row['id'] if row else ""
    finally:
        conn.close()

def create_workspace(user_id: str, name: str) -> str:
    conn = get_db()
    workspace_id = str(uuid.uuid4())
    conn.execute("INSERT INTO workspaces (id, user_id, name) VALUES (?, ?, ?)", (workspace_id, user_id, name))
    conn.commit()
    conn.close()
    return workspace_id

def get_user_workspaces(user_id: str):
    conn = get_db()
    cursor = conn.execute("SELECT * FROM workspaces WHERE user_id = ?", (user_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

def get_workspace(workspace_id: str):
    conn = get_db()
    cursor = conn.execute("SELECT * FROM workspaces WHERE id = ?", (workspace_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def delete_workspace(workspace_id: str):
    conn = get_db()
    conn.execute("DELETE FROM workspaces WHERE id = ?", (workspace_id,))
    conn.commit()
    conn.close()
