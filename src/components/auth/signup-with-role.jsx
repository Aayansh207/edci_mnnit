"use client";

import { SignUp } from "@clerk/nextjs";
import { ROLES } from "@/constants/roles";

export default function SignupWithRole() {
  return (
    <div className="w-full">
      <div className="mb-8 text-center">
        <span className="inline-flex items-center rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
          Student Registration
        </span>
        <h1 className="mt-4 text-2xl font-bold text-white">
          Join EDCI Enterprise Hub
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Create your student account to access recruitment openings, applications, and interview schedules.
        </p>
      </div>

      <div className="flex justify-center">
        <SignUp
          routing="path"
          path="/sign-up"
          signInUrl="/sign-in"
          forceRedirectUrl="/complete-signup"
          unsafeMetadata={{
            requestedRole: ROLES.STUDENT,
          }}
        />
      </div>
    </div>
  );
}
