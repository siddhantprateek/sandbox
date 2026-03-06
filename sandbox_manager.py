import modal


class SandboxManager:
    def __init__(self, app_name: str = "user-sandboxes"):
        self.app = modal.App.lookup(app_name, create_if_missing=True)
        self.base_image = (
            modal.Image.debian_slim()
            .apt_install("tree")
            .pip_install("pandas", "numpy")
        )

    def _get_user_volume(self, user_id: str) -> modal.Volume:
        return modal.Volume.from_name(
            f"user-vol-{user_id}", create_if_missing=True
        )

    def create_sandbox(
        self,
        user_id: str,
        timeout: int = 5 * 60,
        image: modal.Image | None = None,
    ) -> modal.Sandbox:
        volume = self._get_user_volume(user_id)
        sb = modal.Sandbox.create(
            image=image or self.base_image,
            volumes={"/home/user": volume},
            workdir="/home/user",
            timeout=timeout,
            app=self.app,
        )
        return sb

    def run_code(
        self,
        user_id: str,
        code: str,
        language: str = "python",
        timeout: int = 30,
    ) -> dict:
        sb = self.create_sandbox(user_id)
        try:
            if language == "python":
                proc = sb.exec("python", "-c", code, timeout=timeout)
            elif language == "bash":
                proc = sb.exec("bash", "-c", code, timeout=timeout)
            else:
                raise ValueError(f"Unsupported language: {language}")

            stdout = proc.stdout.read()
            stderr = proc.stderr.read()
            proc.wait()

            return {
                "stdout": stdout,
                "stderr": stderr,
                "returncode": proc.returncode,
            }
        finally:
            sb.terminate()

    def run_script_file(
        self,
        user_id: str,
        local_script_path: str,
        remote_filename: str = "script.py",
        timeout: int = 30,
    ) -> dict:
        sb = self.create_sandbox(user_id)
        try:
            with open(local_script_path, "r") as f:
                script_content = f.read()

            # Write script to sandbox filesystem via exec
            escaped = script_content.replace("'", "'\\''")
            sb.exec(
                "bash", "-c",
                f"cat > /home/user/{remote_filename} << 'SCRIPT_EOF'\n{script_content}\nSCRIPT_EOF",
                timeout=10,
            ).wait()

            proc = sb.exec("python", f"/home/user/{remote_filename}", timeout=timeout)
            stdout = proc.stdout.read()
            stderr = proc.stderr.read()
            proc.wait()

            return {
                "stdout": stdout,
                "stderr": stderr,
                "returncode": proc.returncode,
            }
        finally:
            sb.terminate()

    def list_user_files(self, user_id: str, recursive: bool = True) -> list[dict]:
        vol = self._get_user_volume(user_id)
        entries = vol.listdir("/", recursive=recursive)
        return [
            {
                "path": e.path,
                "type": e.type.name,
                "size": e.size,
            }
            for e in entries
        ]

    def cleanup_user_volume(self, user_id: str):
        modal.Volume.delete(f"user-vol-{user_id}")


