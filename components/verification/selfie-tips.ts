import { Glasses, ScanFace, Sun } from "lucide-react"

/** Tips shown before the selfie camera opens: on the intro of a liveness-only
 *  check, or on the selfie briefing after the ID photos. */
export const SELFIE_TIPS = [
  { icon: Sun, title: "Face the light", body: "No window behind you." },
  { icon: Glasses, title: "Show your whole face", body: "No glasses, hats or masks." },
  { icon: ScanFace, title: "Follow the prompts", body: "Smile, blink or turn your head." },
] as const
