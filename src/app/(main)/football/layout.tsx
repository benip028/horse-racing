import FootballSubNav from "@/components/football/FootballSubNav";

export default function FootballLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <FootballSubNav />
      {children}
    </>
  );
}