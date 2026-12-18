"use client";
import dynamic from "next/dynamic";

// Oturum ve tuval durumu localStorage'da yaşar; sunucuda render edip hidrasyon
// uyuşmazlığı yaşamak yerine bileşeni yalnızca tarayıcıda yüklüyoruz.
export const ClientApp = dynamic(() => import("./App").then((m) => m.App), { ssr: false });
