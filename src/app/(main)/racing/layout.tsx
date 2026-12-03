import RacingSubNav from "@/components/racing/RacingSubNav";

export default function RacingLayout({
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