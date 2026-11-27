import React, { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
