"use client";

import { useGuestAuth } from "@/components/guest-shell";
import RadioRow from "@/components/radio-row";
import type { RadioCard } from "@/use-cases/radios";

export default function GuestRadioRow({ radios }: { radios: RadioCard[] }) {
  const open = useGuestAuth();
  return <RadioRow radios={radios} onOpen={(path) => open("login", path)} />;
}
