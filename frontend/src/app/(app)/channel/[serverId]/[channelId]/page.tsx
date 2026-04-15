import { AppShell } from "@/components/layout/app-shell";

interface ChannelPageProps {
  params: Promise<{
    serverId: string;
    channelId: string;
  }>;
}

export default async function ChannelPage({ params }: ChannelPageProps) {
  const { serverId, channelId } = await params;

  return <AppShell showVideoGrid serverId={serverId} channelId={channelId} />;
}
