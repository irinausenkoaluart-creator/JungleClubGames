import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jungle Club Phonics Games",
  description:
    "Three playful jungle adventures for learning English vowel sounds.",
  icons: {
    icon: "/assets/images/logo.jpg",
    shortcut: "/assets/images/logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
