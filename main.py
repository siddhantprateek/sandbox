"""
Claude Agent Backend — runs as a FastAPI server inside Modal.
Each /chat request spawns its own child Modal Sandbox for tool execution.

Usage:
  modal serve main.py        # dev mode with hot-reload
  modal deploy main.py       # production deploy
"""
import modal

app = modal.App("claudesdk-agent")

server_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "fastapi[standard]",
        "uvicorn[standard]",
        "anthropic",
        "python-dotenv",
        "sse-starlette",
    )
    # Use the `ignore` parameter to pass a list of glob patterns (like dockerignore)
    # This prevents uploading unnecessary files like the chat logs or markdown docs.
    .add_local_python_source(
        "claudesdk", 
        ignore=["chat", "*.md", "*.txt", "__pycache__", "*.db", "claudesdk.db"]
    )
    .add_local_file(".env", "/root/.env")
)


volume = modal.Volume.from_name("agent-vol-default", create_if_missing=True)

@app.cls(
    image=server_image,
    timeout=600,
    min_containers=0,
    max_containers=3,
    secrets=[modal.Secret.from_dotenv()],
    volumes={"/workspace": volume},
)
@modal.concurrent(max_inputs=10)
class AgentServer:

    @modal.asgi_app()
    def api(self):
        from fastapi import FastAPI, Request, UploadFile, File
        from fastapi.middleware.cors import CORSMiddleware
        from sse_starlette.sse import EventSourceResponse
        import json

        from claudesdk.agent import agent_stream
        from claudesdk.tools import get_manager, set_sandbox, clear_sandbox
        from claudesdk.db import init_db, create_user, create_workspace, get_user_workspaces, delete_workspace
        from pydantic import BaseModel

        # Ensure DB is initialized
        init_db()

        class UserCreate(BaseModel):
            name: str
            email: str

        class WorkspaceCreate(BaseModel):
            user_id: str
            name: str

        class SetupRequest(BaseModel):
            name: str
            email: str
            workspace_name: str

        api_app = FastAPI(title="Claude Agent Backend")

        api_app.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

        @api_app.get("/health")
        def health():
            import os
            return {
                "status": "ok",
                "model": os.environ.get("MODEL", "claude-sonnet-4-20250514"),
            }

        @api_app.post("/setup")
        def api_setup(req: SetupRequest):
            user_id = create_user(req.name, req.email)
            ws_id = create_workspace(user_id, req.workspace_name)
            return {
                "user_id": user_id, 
                "workspace_id": ws_id,
                "message": f"Successfully created user {req.name} and workspace {req.workspace_name}"
            }

        @api_app.post("/users")
        def api_create_user(user: UserCreate):
            user_id = create_user(user.name, user.email)
            return {"user_id": user_id}

        @api_app.post("/workspaces")
        def api_create_workspace(ws: WorkspaceCreate):
            ws_id = create_workspace(ws.user_id, ws.name)
            return {"workspace_id": ws_id}

        @api_app.get("/users/{user_id}/workspaces")
        def api_get_workspaces(user_id: str):
            return get_user_workspaces(user_id)

        @api_app.delete("/workspaces/{workspace_id}")
        def api_delete_workspace(workspace_id: str):
            delete_workspace(workspace_id)
            return {"status": "success", "deleted": workspace_id}

        @api_app.get("/files")
        def api_list_files(workspace_id: str = "default", path: str = "/"):
            manager = get_manager()
            vol = manager._get_volume(workspace_id)
            try:
                entries = vol.listdir(path)
                files = []
                for f in entries:
                    # Usually `type == 2` is directory, `1` is file in Modal ENUMs
                    files.append({
                        "name": f.path.split("/")[-1] if "/" in f.path else f.path,
                        "path": f.path,
                        "type": "directory" if getattr(f, "type", 1) == 2 else "file",
                        "size": getattr(f, "size", 0)
                    })
                return {"files": files}
            except Exception as e:
                return {"error": str(e)}

        @api_app.post("/chat")
        async def chat_endpoint(request: Request):
            body = await request.json()
            prompt = body.get("prompt", "")
            workspace_id = body.get("workspace_id", "default")
            
            if not prompt:
                return {"error": "Prompt is required."}

            async def sandboxed_stream():
                # 1. Spin up a fresh sandbox for this request, bound to this workspace volume
                manager = get_manager()
                sb = await manager.create_sandbox(user_id=workspace_id)
                set_sandbox(sb)

                try:
                    # 2. Run the agent loop — all tools execute inside the sandbox
                    async for chunk in agent_stream(prompt):
                        yield chunk
                finally:
                    # 3. Tear down the sandbox when request is done
                    await clear_sandbox()

            return EventSourceResponse(sandboxed_stream())

        @api_app.post("/upload")
        async def upload_file(file: UploadFile = File(...), path: str = "", workspace_id: str = "default"):
            """Upload a file to the shared volume that sandboxes can access."""
            try:
                # Determine upload path
                upload_path = path.strip("/") if path else file.filename
                if not upload_path:
                    return {"error": "No filename provided"}
                
                # Read file content
                content = await file.read()
                
                # Create a temporary sandbox to write the file, targeting the specific workspace
                manager = get_manager()
                sandbox = await manager.create_sandbox(user_id=workspace_id)
                
                try:
                    # Write file using sandbox
                    async with sandbox.open(f"/workspace/{upload_path}", "wb") as f:
                        await f.write.aio(content)
                    
                    return {
                        "message": f"File uploaded successfully to {upload_path}",
                        "filename": file.filename,
                        "path": upload_path,
                        "size": len(content)
                    }
                finally:
                    # Clean up sandbox
                    await sandbox.terminate.aio()
                    
            except Exception as e:
                return {"error": f"Upload failed: {str(e)}"}

        return api_app
