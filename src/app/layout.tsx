import type { Metadata } from "next";
import { Cinzel, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const cinzel = Cinzel({
  subsets: ["latin"],
  variable: "--font-cinzel",
  weight: ["500", "600", "700"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "Conquerors of Wraeclast — PoE2 Endgame Castle War Map & OBS Overlay",
  description:
    "Live interactive Atlas faction war map, tactical graph radar, historical timelapse, Discord alerts, and OBS/Twitch overlay for Path of Exile 2: Conquerors of Wraeclast.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${cinzel.variable} ${inter.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen antialiased selection:bg-[#c89b3c]/30 selection:text-[#f5e6c8]">
        {children}
      </body>
    </html>
  );
}
