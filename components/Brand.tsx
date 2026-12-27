import Image from "next/image";

export function BrandMark({ className = "h-9 w-[190px]" }: { className?: string }) {
  return <Image src="/brand/logo-badge.png" alt="eightsquare-labs" width={2164} height={378} priority className={`object-contain ${className}`} />;
}
