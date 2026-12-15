// Every route here redirects to /profile/*; no chrome needed.
export default function RetiredProfileSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
