import { useState, useEffect } from 'react';
import { Archive, RefreshCcw } from 'lucide-react';
import { Button } from '../ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '../ui/drawer';
import {
  TreeProvider,
  TreeView,
  TreeNode,
  TreeNodeTrigger,
  TreeNodeContent,
  TreeIcon,
  TreeExpander,
  TreeLabel,
} from '../ui/tree';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { BASE_URL } from '../../lib/chat.api';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
}

export function FileTreeDrawer() {
  const { activeWorkspaceId } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<FileNode[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchFiles = async () => {
    if (!activeWorkspaceId) return;
    try {
      setLoading(true);
      const res = await fetch(`${BASE_URL}/files?workspace_id=${activeWorkspaceId}`);
      if (res.ok) {
        const data = await res.json();
        setFiles(data.files || []);
      }
    } catch (e) {
      console.error("Failed to fetch volume files", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchFiles();
    }
  }, [open, activeWorkspaceId]);

  // Recursively map flat file array to tree view if needed,
  // Modal `vol.listdir` returns flat paths like ["/folder/a", "/file.md"] by default.
  // For now, we will map them linearly using the Tree primitives.
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="ghost" size="icon" className="shrink-0 relative">
          <Archive className="h-5 w-5" />
          <span className="sr-only">Artifacts</span>
        </Button>
      </DrawerTrigger>

      <DrawerContent className="w-[300px] sm:w-[400px]">
        <DrawerHeader className="border-b pb-4 shrink-0 flex items-center justify-between">
          <DrawerTitle className="flex items-center gap-2">
            <Archive className="h-5 w-5" />
            Artifacts Directory
          </DrawerTitle>
          <Button
            variant="ghost"
            size="icon"
            onClick={fetchFiles}
            disabled={loading}
            className="h-8 w-8"
          >
            <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </DrawerHeader>

        <div className="flex-1 overflow-auto p-4 max-w-2xl mx-auto w-full">
          {files.length === 0 && !loading ? (
            <div className="text-center text-muted-foreground mt-10">
              No files found in workspace sandbox.
            </div>
          ) : (
            <TreeProvider animateExpand showIcons className="bg-background rounded-lg border border-border mt-2 p-2">
              <TreeView>
                {files.map((file) => (
                  <TreeNode key={file.path} nodeId={file.path}>
                    <TreeNodeTrigger>
                      <TreeExpander />
                      <TreeIcon />
                      <TreeLabel>{file.path.replace(/^\//, '')}</TreeLabel>
                    </TreeNodeTrigger>
                  </TreeNode>
                ))}
              </TreeView>
            </TreeProvider>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
