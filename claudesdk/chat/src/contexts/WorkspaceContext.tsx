import { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';

export interface Workspace {
  id: string;
  user_id: string;
  name: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
}

interface WorkspaceContextType {
  user: User | null;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  isLoading: boolean;
  setupUser: (name: string, email: string, workspaceName: string) => Promise<void>;
  createWorkspace: (name: string) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  setActiveWorkspaceId: (id: string) => void;
  logout: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

const API_BASE_URL = '/api';

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const cached = localStorage.getItem('claude_agent_user');
    return cached ? JSON.parse(cached) : null;
  });
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(() => {
    return localStorage.getItem('claude_agent_workspace_id');
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (user) {
      localStorage.setItem('claude_agent_user', JSON.stringify(user));
      fetchWorkspaces(user.id);
    } else {
      localStorage.removeItem('claude_agent_user');
      setWorkspaces([]);
      setActiveWorkspaceId(null);
    }
  }, [user]);

  useEffect(() => {
    if (activeWorkspaceId) {
      localStorage.setItem('claude_agent_workspace_id', activeWorkspaceId);
    } else {
      localStorage.removeItem('claude_agent_workspace_id');
    }
  }, [activeWorkspaceId]);

  const fetchWorkspaces = async (userId: string) => {
    try {
      setIsLoading(true);
      const res = await fetch(`${API_BASE_URL}/users/${userId}/workspaces`);
      if (res.ok) {
        const data = await res.json();
        setWorkspaces(data);
        if (data.length > 0 && !activeWorkspaceId) {
          setActiveWorkspaceIdState(data[0].id);
        } else if (data.length > 0 && activeWorkspaceId) {
          // Check if active workspace still exists
          if (!data.find((w: Workspace) => w.id === activeWorkspaceId)) {
            setActiveWorkspaceIdState(data[0].id);
          }
        }
      }
    } catch (error) {
      console.error("Failed to fetch workspaces", error);
    } finally {
      setIsLoading(false);
    }
  };

  const setupUser = async (name: string, email: string, workspaceName: string) => {
    try {
      setIsLoading(true);
      const res = await fetch(`${API_BASE_URL}/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, workspace_name: workspaceName })
      });
      if (res.ok) {
        const data = await res.json();
        setUser({ id: data.user_id, name, email });
        setActiveWorkspaceIdState(data.workspace_id);
      } else {
        throw new Error('Setup failed');
      }
    } catch (error) {
      console.error("Setup error", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const createWorkspace = async (name: string) => {
    if (!user) return;
    try {
      setIsLoading(true);
      const res = await fetch(`${API_BASE_URL}/workspaces`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, name })
      });
      if (res.ok) {
        const data = await res.json();
        await fetchWorkspaces(user.id);
        setActiveWorkspaceIdState(data.workspace_id);
      }
    } catch (error) {
      console.error("Create workspace error", error);
    } finally {
      setIsLoading(false);
    }
  };

  const deleteWorkspace = async (id: string) => {
    if (!user) return;
    try {
      setIsLoading(true);
      const res = await fetch(`${API_BASE_URL}/workspaces/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchWorkspaces(user.id);
        // fetchWorkspaces will reset activeWorkspaceId if the active one was deleted
      }
    } catch (error) {
      console.error("Delete workspace error", error);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
  };

  const setActiveWorkspaceId = (id: string | null) => {
    setActiveWorkspaceIdState(id);
  }

  return (
    <WorkspaceContext.Provider value={{
      user,
      workspaces,
      activeWorkspaceId,
      isLoading,
      setupUser,
      createWorkspace,
      deleteWorkspace,
      setActiveWorkspaceId,
      logout
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}
