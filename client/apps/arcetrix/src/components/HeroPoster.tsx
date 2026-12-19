import Image from "next/image";

// Transparent first frame of hero-scene, also used for reduced motion and WebGL failure.
export default function HeroPoster({ className }: { className?: string }) {
  return <Image className={className} src="/art/core-channels.webp" width={1640} height={1320} alt="" preload />;
}
