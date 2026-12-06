import RacingSubNav from "@/components/racing/RacingSubNav";

export default function HorseModuleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <RacingSubNav />
      {children}
    </>
  );
}