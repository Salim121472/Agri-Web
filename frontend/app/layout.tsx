import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ReduxProvider from "../redux/provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Agribusiness | Agriculture Medicine Shop",
    template: "%s",
  },
  description:
    "Agriculture medicine shop management and online product catalog.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* Browser extensions (e.g. ColorZilla, Grammarly) add attributes to <body>; ignore those differences. */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
      <ReduxProvider>{children}</ReduxProvider>
      </body>
    </html>
  );
}