"use client";

interface UploadedImageProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  className: string;
}

/**
 * Renders a user-uploaded base64/data URL image without Next.js image optimization,
 * which does not support client-side data URIs.
 */
export default function UploadedImage({ src, alt, width, height, className }: UploadedImageProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- user-uploaded data URL, cannot be optimized
    <img src={src} alt={alt} width={width} height={height} className={className} />
  );
}
