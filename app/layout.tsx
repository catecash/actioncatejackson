import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "actioncatejackson | ARM",
  description: "A local-first action relationship management prototype",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
