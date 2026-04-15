import { apiFetch } from "@/lib/api-client";

export interface SearchResponse {
  users: { id: string; username: string }[];
  messages: { id: string; content: string }[];
}

export function searchGlobal(query: string) {
  return apiFetch<SearchResponse>(`/search?q=${encodeURIComponent(query)}`);
}

export interface ChannelMessageDto {
  id: string;
  channel_id: string;
  author_id: string;
  author_username: string | null;
  author_avatar_url?: string | null;
  content: string;
  created_at: string;
  edited_at?: string | null;
  deleted_at?: string | null;
}

export function listChannelMessages(channelId: string) {
  return apiFetch<ChannelMessageDto[]>(`/channels/${channelId}/messages`);
}

export function createChannelMessage(channelId: string, content: string) {
  return apiFetch<ChannelMessageDto>(`/channels/${channelId}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export function updateChannelMessage(
  channelId: string,
  messageId: string,
  content: string,
) {
  return apiFetch<ChannelMessageDto>(
    `/channels/${channelId}/messages/${messageId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ content }),
    },
  );
}

export function deleteChannelMessage(channelId: string, messageId: string) {
  return apiFetch<void>(`/channels/${channelId}/messages/${messageId}`, {
    method: "DELETE",
  });
}
