import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/racing",
    name: "HKJC 賽馬與足球分析",
    short_name: "HKJC 分析",
    description:
      "香港賽馬會賽馬 V3.8 分析、足球賠率與專業參考 — 可安裝至主畫面",
    start_url: "/racing",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#fafafa",
    theme_color: "#059669",
    lang: "zh-Hant",
    categories: ["sports", "finance"],
    icons: [
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "V3.8 分析",
        short_name: "分析",
        url: "/racing/analyze",
        icons: [{ src: "/icon", sizes: "512x512", type: "image/png" }],
      },
      {
        name: "足球分析",
        short_name: "足球",
        url: "/football/analyze",
        icons: [{ src: "/icon", sizes: "512x512", type: "image/png" }],
      },
    ],
  };
}