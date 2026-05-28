import { useEffect, useState } from "react";
import { MonitorPlay, Sparkles } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/lib/tauri";

interface BootInfo {
  platform: string;
  appName: string;
  version: string;
}

export function BootStatus() {
  const [bootInfo, setBootInfo] = useState<BootInfo | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    invoke<BootInfo>("get_boot_info")
      .then(setBootInfo)
      .catch(() => setBootInfo(null));
  }, []);

  return (
    <div className="boot-pill">
      <Sparkles size={14} />
      {bootInfo ? `${bootInfo.appName} ${bootInfo.version} · ${bootInfo.platform}` : "网页预览模式"}
      <MonitorPlay size={14} />
    </div>
  );
}
