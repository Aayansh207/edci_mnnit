import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isProtectedRoute = createRouteMatcher([
  "/api/v1/(.*)",
  "/api/auth/me",
  "/admin(.*)",
  "/student(.*)",
  "/dashboard(.*)",
  "/profile(.*)",
  "/applications(.*)",
]);

const clerk = clerkMiddleware((auth, req) => {
  if (isProtectedRoute(req)) {
    if (req.nextUrl.pathname.startsWith("/api/")) {
      if (!auth().userId) {
        return NextResponse.json(
          { success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } },
          { status: 401 }
        );
      }
    } else {
      auth().protect();
    }
  }
});

export default function middleware(request, event) {
  const path = request.nextUrl.pathname;
  if (
    process.env.NODE_ENV === "development" &&
    (path === "/admin-preview" || path.startsWith("/admin-preview/"))
  ) {
    const headers = new Headers(request.headers);
    headers.set("x-edci-preview", "1");
    return NextResponse.next({ request: { headers } });
  }
  return clerk(request, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
