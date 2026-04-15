import { apiFetch } from "@/lib/api-client";

export const MAX_CATEGORIES_PER_SERVER = 6;
export const MAX_CHANNELS_PER_SERVER = 6;

export interface ServerDto {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  is_public?: boolean;
  created_at: string;
}

export interface ServerDetailDto {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  is_public: boolean;
  created_at: string;
}

export interface CategoryDto {
  id: string;
  server_id: string;
  name: string;
  position: number;
}

export interface ChannelDto {
  id: string;
  server_id: string;
  category_id: string | null;
  name: string;
  topic: string | null;
  is_voice: boolean;
  position: number;
}

export interface ServerMemberDto {
  user_id: string;
  username: string;
  avatar_url?: string | null;
  nickname: string | null;
  member_role: "owner" | "admin" | "member";
  joined_at: string;
}

export interface ServerPresenceDto {
  active_user_ids: string[];
}

export function listServers() {
  return apiFetch<ServerDto[]>("/servers");
}

export function getServer(serverId: string) {
  return apiFetch<ServerDetailDto>(`/servers/${serverId}`);
}

export function createServer(payload: {
  name: string;
  description?: string;
  is_public?: boolean;
}) {
  return apiFetch<ServerDto>("/servers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateServer(
  serverId: string,
  payload: {
    name: string;
    is_public: boolean;
  },
) {
  return apiFetch<ServerDetailDto>(`/servers/${serverId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function listPublicServers(search?: string) {
  const params = new URLSearchParams();
  if (search) {
    params.append("search", search);
  }
  const url = `/servers/public/list${params.toString() ? `?${params.toString()}` : ""}`;
  return apiFetch<ServerDto[]>(url);
}

export function joinServer(serverId: string) {
  return apiFetch<void>(`/servers/${serverId}/join`, {
    method: "POST",
  });
}

export function leaveServer(serverId: string) {
  return apiFetch<void>(`/servers/${serverId}/leave`, {
    method: "DELETE",
  });
}

export function deleteServer(serverId: string) {
  return apiFetch<void>(`/servers/${serverId}`, {
    method: "DELETE",
  });
}

export function getServerMembers(serverId: string) {
  return apiFetch<ServerMemberDto[]>(`/servers/${serverId}/members`);
}

export function getServerPresence(serverId: string) {
  return apiFetch<ServerPresenceDto>(`/servers/${serverId}/presence`);
}

export function setMemberRole(
  serverId: string,
  userId: string,
  memberRole: "owner" | "admin" | "member",
) {
  return apiFetch<void>(`/servers/${serverId}/members/${userId}/role`, {
    method: "POST",
    body: JSON.stringify({ member_role: memberRole }),
  });
}

export function removeMember(serverId: string, userId: string) {
  return apiFetch<void>(`/servers/${serverId}/members/${userId}`, {
    method: "DELETE",
  });
}

export function createCategory(
  serverId: string,
  payload: { name: string; position?: number },
) {
  return apiFetch<CategoryDto>(`/servers/${serverId}/categories`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listCategories(serverId: string) {
  return apiFetch<CategoryDto[]>(`/servers/${serverId}/categories`);
}

export function createChannel(
  serverId: string,
  payload: {
    name: string;
    category_id?: string | null;
    topic?: string;
    is_voice?: boolean;
    position?: number;
  },
) {
  return apiFetch<ChannelDto>(`/servers/${serverId}/channels`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listChannels(serverId: string) {
  return apiFetch<ChannelDto[]>(`/servers/${serverId}/channels`);
}

export function updateChannel(
  serverId: string,
  channelId: string,
  payload: {
    name?: string;
    category_id?: string | null;
  },
) {
  return apiFetch<ChannelDto>(`/servers/${serverId}/channels/${channelId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteChannel(serverId: string, channelId: string) {
  return apiFetch<void>(`/servers/${serverId}/channels/${channelId}`, {
    method: "DELETE",
  });
}
