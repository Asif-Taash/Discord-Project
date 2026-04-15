"use client";

import { type ReactNode } from "react";

import { Hash, Plus, Settings } from "lucide-react";

import { cn } from "@/lib/utils";

interface ServerSettingsMenuProps {
  open: boolean;
  canViewServerSettings: boolean;
  canViewCategorySettings: boolean;
  canViewChannelSettings: boolean;
  onServerSettings: () => void;
  onCategorySettings: () => void;
  onChannelSettings: () => void;
}

function MenuButton({
  icon,
  label,
  onClick,
  tone,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  tone: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition",
        tone,
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function ServerSettingsMenu({
  open,
  canViewServerSettings,
  canViewCategorySettings,
  canViewChannelSettings,
  onServerSettings,
  onCategorySettings,
  onChannelSettings,
}: ServerSettingsMenuProps) {
  if (!open) return null;

  const hasVisibleItem =
    canViewServerSettings || canViewCategorySettings || canViewChannelSettings;

  if (!hasVisibleItem) return null;

  return (
    <div className="absolute left-1 top-full z-30 mt-2 w-62 overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(145deg,rgba(10,27,44,0.98),rgba(6,16,32,0.96))] shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
      <div className="space-y-1 p-2">
        {canViewServerSettings ? (
          <MenuButton
            icon={<Settings size={16} className="text-cyan-200" />}
            label="Sunucu Ayarları"
            onClick={onServerSettings}
            tone="text-cyan-100 hover:bg-cyan-400/10 hover:text-white"
          />
        ) : null}
        {canViewCategorySettings ? (
          <MenuButton
            icon={<Hash size={16} className="text-cyan-200" />}
            label="Kategori Ayarları"
            onClick={onCategorySettings}
            tone="text-cyan-100 hover:bg-cyan-400/10 hover:text-white"
          />
        ) : null}
        {canViewChannelSettings ? (
          <MenuButton
            icon={<Plus size={16} className="text-cyan-200" />}
            label="Kanal Ayarları"
            onClick={onChannelSettings}
            tone="text-cyan-100 hover:bg-cyan-400/10 hover:text-white"
          />
        ) : null}
      </div>
    </div>
  );
}
