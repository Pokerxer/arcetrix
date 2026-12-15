import Image, { type ImageProps } from 'next/image';

interface LogoProps extends Omit<ImageProps, 'src' | 'alt' | 'width' | 'height'> {
  iconOnly?: boolean;
}

export default function Logo({ iconOnly = false, className, ...props }: LogoProps) {
  if (iconOnly) {
    return (
      <Image
        src="/arcetrix-mark-white.png"
        alt="Arcetrix Core"
        width={32}
        height={32}
        className={className}
        {...props}
      />
    );
  }
  return (
    <Image
      src="/arcetrix-wordmark.png"
      alt="Arcetrix Core"
      width={123}
      height={32}
      className={`h-8 w-auto object-contain dark:brightness-0 dark:invert ${className ?? ''}`}
      {...props}
    />
  );
}
