export function BrandMark({ className = "" }: { className?: string }) {
  return (
    // The monogram is the vector from the TeamBaze Stitch wordmark export.
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`tb-brand-mark ${className}`} src="/teambaze-mark.svg" alt="" width={40} height={40} />
  );
}
