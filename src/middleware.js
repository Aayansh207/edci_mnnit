import { retrySeconds } from "./lib/request-limits";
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
      const wait = retrySeconds(auth().userId, req.nextUrl.pathname, req.method);
      if (wait) return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Please retry later" } },
        { status: 429, headers: { "Retry-After": String(wait), "Cache-Control": "no-store" } }
      );
    } else {
      auth().protect();
    }
  }
});

export default async function middleware(request, event) {
  const path = request.nextUrl.pathname;
  if (
    process.env.NODE_ENV === "development" &&
    (path === "/admin-preview" || path.startsWith("/admin-preview/"))
  ) {
    const headers = new Headers(request.headers);
    headers.set("x-edci-preview", "1");
    return NextResponse.next({ request: { headers } });
  }
  const response = await clerk(request, event);
  // Next dev can proxy numeric loopback rewrites back into this middleware.
  // Preserve Clerk's request headers and only collapse an exact self-rewrite.
  if (response && process.env.NODE_ENV === "development" &&
      ["127.0.0.1", "localhost"].includes(request.headers.get("host")?.split(":")[0]) &&
      response.headers.get("x-middleware-rewrite") === request.url) {
    response.headers.delete("x-middleware-rewrite");
    response.headers.set("x-middleware-next", "1");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
