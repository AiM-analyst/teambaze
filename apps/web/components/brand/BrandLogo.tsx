export function BrandLogo({ className = "" }: { className?: string }) {
  return (
    // Official TeamBaze wordmark supplied by the brand team.
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`tb-brand-logo ${className}`} src="/teambaze-logo.png" alt="TeamBaze" width={260} height={87} />
  );
}
