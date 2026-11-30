import { DeviceFrame } from "@/components/DeviceFrame";

/** The desk device: full screen on the Pi's 7" panel, a 1024×600 mockup on a laptop. */
export default function DeviceLayout({ children }: { children: React.ReactNode }) {
  return <DeviceFrame>{children}</DeviceFrame>;
}
