"""
Tools + System Prompt for the Claude Agent.

Each chat request gets its own Modal Sandbox.
Tool handlers execute inside the active sandbox.
"""
import modal

# -----------------
# SYSTEM PROMPT
# -----------------
SYSTEM_PROMPT = """You are a coding agent executing in an isolated remote Sandbox.
Your working directory is /workspace.
Use tools to solve tasks. Act, don't explain."""


# -----------------
# PER-REQUEST SANDBOX MANAGER
# -----------------
class SandboxManager:
    """Creates and manages a child Modal Sandbox per chat request."""

    def __init__(self, app_name: str = "claudesdk-sandboxes"):
        self.app = modal.App.lookup(app_name, create_if_missing=True)
        self.base_image = (
            modal.Image.debian_slim(python_version="3.12")
            .apt_install("tree", "git", "curl")
            .pip_install("pandas", "numpy", "requests")
        )

    def _get_volume(self, user_id: str) -> modal.Volume:
        return modal.Volume.from_name(
            f"agent-vol-{user_id}", create_if_missing=True
        )

    async def create_sandbox(self, user_id: str = "default", timeout: int = 600) -> modal.Sandbox:
        """Spin up a fresh sandbox for one chat request."""
        volume = self._get_volume(user_id)
        return await modal.Sandbox.create.aio(
            image=self.base_image,
            volumes={"/workspace": volume},
            workdir="/workspace",
            timeout=timeout,
            app=self.app,
        )


# Shared manager (lightweight — just holds image/app config)
_manager = SandboxManager()

# Per-request active sandbox (set by main.py before agent loop runs)
_active_sandbox: modal.Sandbox | None = None


def set_sandbox(sb: modal.Sandbox):
    global _active_sandbox
    _active_sandbox = sb


async def clear_sandbox():
    global _active_sandbox
    if _active_sandbox:
        try:
            await _active_sandbox.terminate.aio()
        except Exception:
            pass
    _active_sandbox = None


def get_manager() -> SandboxManager:
    return _manager


def _sb() -> modal.Sandbox:
    if _active_sandbox is None:
        raise RuntimeError("No active sandbox — call set_sandbox() first")
    return _active_sandbox


# -----------------
# TOOL HANDLERS (execute inside per-request sandbox)
# -----------------
async def run_bash(command: str) -> str:
    """Run a shell command inside the sandbox."""
    dangerous = ["rm -rf /", "mkfs"]
    for d in dangerous:
        if d in command:
            return f"Error: Command contains dangerous substring '{d}'"
    try:
        proc = await _sb().exec.aio("bash", "-c", command, timeout=120)
        stdout = await proc.stdout.read.aio()
        stderr = await proc.stderr.read.aio()
        await proc.wait.aio()
        out = (stdout + stderr).strip()
        return out[:50000] if out else "(no output)"
    except Exception as e:
        return f"Error: {e}"


async def run_read(path: str) -> str:
    """Read a file from the sandbox."""
    try:
        proc = await _sb().exec.aio("cat", path, timeout=30)
        stdout = await proc.stdout.read.aio()
        stderr = await proc.stderr.read.aio()
        await proc.wait.aio()
        if proc.returncode != 0:
            return f"Error: {stderr.strip()}"
        return stdout[:50000]
    except Exception as e:
        return f"Error: {e}"


async def run_write(path: str, content: str) -> str:
    """Write a file inside the sandbox."""
    try:
        proc = await _sb().exec.aio("bash", "-c", f"mkdir -p $(dirname '{path}')")
        await proc.wait.aio()
        # Open file async mode... wait Modal Sandbox .open is unfortunately blocking, but passing .aio might not work for `with` ?
        # Actually Modal supports `async with await Sandbox.open.aio()` maybe, let me check the user terminal for open!
        # Terminal warning says:
        # Suggested rewrite: `async with _sb().open(path, "w") as f:`
        # and `await f.write.aio(content)`
        async with _sb().open(path, "w") as f:
            await f.write.aio(content)
        return f"Wrote {len(content)} bytes to {path}"
    except Exception as e:
        return f"Error: {e}"


async def run_edit(path: str, old_text: str, new_text: str) -> str:
    """Edit a file by replacing text inside the sandbox."""
    try:
        proc = await _sb().exec.aio("cat", path, timeout=30)
        content = await proc.stdout.read.aio()
        await proc.wait.aio()
        if proc.returncode != 0:
            return f"Error: File not found — {path}"

        if old_text not in content:
            return f"Error: old_text not found in {path}"

        content = content.replace(old_text, new_text, 1)
        async with _sb().open(path, "w") as f:
            await f.write.aio(content)
        return f"Replaced first occurrence of {len(old_text)} chars in {path}"
    except Exception as e:
        return f"Error: {e}"


# -----------------
# TOOL DICTIONARY MAP (s02 pattern — unchanged)
# -----------------
TOOL_HANDLERS = {
    "bash": run_bash,
    "read_file": run_read,
    "write_file": run_write,
    "edit_file": run_edit,
}

# -----------------
# ANTHROPIC SCHEMAS (unchanged)
# -----------------
TOOLS = [
    {
        "name": "bash",
        "description": "Run a shell command",
        "input_schema": {
            "type": "object",
            "properties": {"command": {"type": "string"}},
            "required": ["command"],
        },
    },
    {
        "name": "read_file",
        "description": "Read file contents",
        "input_schema": {
            "type": "object",
            "properties": {"path": {"type": "string"}},
            "required": ["path"],
        },
    },
    {
        "name": "write_file",
        "description": "Write a file",
        "input_schema": {
            "type": "object",
            "properties": {
                "path": {"type": "string"},
                "content": {"type": "string"},
            },
            "required": ["path", "content"],
        },
    },
    {
        "name": "edit_file",
        "description": "Replace exact text in a file",
        "input_schema": {
            "type": "object",
            "properties": {
                "path": {"type": "string"},
                "old_text": {"type": "string"},
                "new_text": {"type": "string"},
            },
            "required": ["path", "old_text", "new_text"],
        },
    },
]
