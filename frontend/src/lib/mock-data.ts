import type { AppUser, Channel, Message, Server } from "@/types/domain";

export const demoServers: Server[] = [
  { id: "s1", name: "Pulse" },
  { id: "s2", name: "Design Guild" },
  { id: "s3", name: "Product Lab" },
  { id: "s4", name: "Audio Pods" },
];

export const demoChannels: Channel[] = [
  { id: "c1", serverId: "s1", category: "Community", name: "general" },
  { id: "c2", serverId: "s1", category: "Community", name: "showcase" },
  {
    id: "c3",
    serverId: "s1",
    category: "Voice",
    name: "stage-room",
    isVoice: true,
  },
  { id: "c4", serverId: "s1", category: "Team", name: "backend" },
];

export const demoUsers: AppUser[] = [
  { id: "u1", username: "Aylin", status: "online" },
  { id: "u2", username: "Kerem", status: "idle" },
  { id: "u3", username: "Mina", status: "dnd" },
  { id: "u4", username: "Arda", status: "online" },
];

export const demoMessages: Message[] = [
  {
    id: "m1",
    channelId: "c1",
    author: demoUsers[0],
    content: "Yeni onboarding akışını canlıya aldım. Geri bildirim bırakın.",
    timestamp: new Date().toISOString(),
  },
  {
    id: "m2",
    channelId: "c1",
    author: demoUsers[1],
    content: "UI hızlandı, Framer geçişleri tam kıvamında.",
    timestamp: new Date().toISOString(),
  },
];
