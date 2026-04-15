export type UserStatus = "online" | "idle" | "dnd" | "offline";

export interface AppUser {
  id: string;
  username: string;
  avatarUrl?: string;
  status?: UserStatus;
}

export interface Server {
  id: string;
  name: string;
  description?: string | null;
  icon?: string;
  owner_id?: string;
  ownerId?: string;
  is_public?: boolean;
  created_at?: string;
}

export interface Channel {
  id: string;
  serverId: string;
  category: string;
  name: string;
  isVoice?: boolean;
}

export interface Message {
  id: string;
  channelId: string;
  author: AppUser;
  content: string;
  timestamp: string;
  editedAt?: string | null;
  deletedAt?: string | null;
}
