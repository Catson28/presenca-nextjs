import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/new-password-form";

export const metadata: Metadata = { title: "Nova palavra-passe — Presença", robots: { index: false } };

export default function NewPasswordPage() {
  return <NewPasswordForm />;
}
