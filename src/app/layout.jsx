
import "./global.css";
import { ClerkProvider } from "@clerk/nextjs";

export const metadata = {
  title: "EDCI Enterprise Hub",
  description: "Empowering student innovation and startup incubation.",
};

export default function RootLayout({ children }) {
  const localWithoutClerk = process.env.NODE_ENV === "development" &&
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  return (
    <html lang="en">
      <body className="antialiased bg-black text-slate-900 min-h-screen font-sans">
        {localWithoutClerk ? children : <ClerkProvider>{children}</ClerkProvider>}
      </body>
    </html>
  );
}
