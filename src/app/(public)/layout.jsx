import PublicNavbar from "@/components/layout/public-navbar";
import PublicFooter from "@/components/layout/public-footer";
import PublicReveals from "@/components/layout/public-reveals";
import ui from "@/components/layout/public.module.css";

export default function PublicLayout({ children }) {
  return (
    <div className={ui.site}>
      <PublicNavbar />
      <PublicReveals />
      <main className="flex-grow">{children}</main>
      <PublicFooter />
    </div>
  );
}
