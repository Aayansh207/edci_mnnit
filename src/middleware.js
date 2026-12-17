import { clerkMiddleware } from "@clerk/nextjs/server";

const clerk = clerkMiddleware();

export default function middleware(request, event) {
  const path = request.nextUrl.pathname;
  if (
    process.env.NODE_ENV === "development" &&
    (path === "/admin-preview" || path.startsWith("/admin-preview/"))
  )
    return;
  return clerk(request, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
