import { redirect } from "next/navigation";

/** 舊書籤 /racing → 首頁 */
export default function LegacyRacingIndexPage() {
  redirect("/");
}