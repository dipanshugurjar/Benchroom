import type { Metadata } from "next";
import { LiveRoomView } from "@/components/live/LiveRoomView";

export const metadata: Metadata = {
  title: "Live moot",
  description:
    "A live 1v1 moot court: two counsel, an AI bench, camera, voice and text, ending in a ruling.",
};

export default async function LiveRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LiveRoomView roomId={id} />;
}
