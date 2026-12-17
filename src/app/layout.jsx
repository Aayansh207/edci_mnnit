import "./global.css";
import { headers } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";

export const metadata = {
  title: "EDCI Enterprise Hub",
  description: "Empowering student innovation and startup incubation.",
};

export default function RootLayout({ children }) {
  const localPreview = process.env.NODE_ENV === "development" && headers().get("x-edci-preview") === "1";
  return (
    <html lang="en">
      <body className="antialiased bg-black text-slate-900 min-h-screen font-sans">
        {localPreview ? children : <ClerkProvider>{children}</ClerkProvider>}
      </body>
    </html>
  );
}
