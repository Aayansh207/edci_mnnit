import "./global.css";
import { headers } from "next/headers";
import { ClerkProvider } from "@clerk/nextjs";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata = {
  title: "EDCI Enterprise Hub",
  description: "Empowering student innovation and startup incubation.",
};

export default function RootLayout({ children }) {
  const localPreview = process.env.NODE_ENV === "development" && headers().get("x-edci-preview") === "1";
  const content = <ThemeProvider>{children}</ThemeProvider>;
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-white font-sans text-zinc-900 antialiased transition-colors duration-200 dark:bg-black dark:text-white">
        {localPreview ? content : <ClerkProvider>{content}</ClerkProvider>}
      </body>
    </html>
  );
}
