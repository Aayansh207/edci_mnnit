import ui from "@/components/layout/public.module.css";
import PageCircuitry from "./page-circuitry";

export default function PublicPageHeader({ variant, label, title, accent, children, actions }) {
  return (
    <header className={ui.masthead}>
      <PageCircuitry variant={variant} />
      <p data-public-reveal="badge" className={ui.badge}>{label}</p>
      <h1 data-public-reveal="title">
        {title} <span className={ui.titleAccent}>{accent}</span>
      </h1>
      {children && <p data-public-reveal="intro" className={ui.intro}>{children}</p>}
      {actions && (
        <div data-public-reveal="actions" className="mt-7 flex flex-wrap justify-center gap-3">
          {actions}
        </div>
      )}
    </header>
  );
}
