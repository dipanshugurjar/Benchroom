import type { Metadata } from "next";
import { LiveLobby } from "@/components/live/LiveLobby";

export const metadata: Metadata = {
  title: "Live 1v1",
  description:
    "Argue a moot against another person, live. Two counsel, an AI bench, camera, voice and text in one room.",
};

export default function LivePage() {
  return <LiveLobby />;
}
