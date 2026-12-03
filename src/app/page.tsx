import type { Metadata } from "next";
import { ResetForm } from "@/components/auth/reset-form";

export const metadata: Metadata = { title: "Recuperar palavra-passe — Presença", robots: { index: false } };

export default function ResetPage() {
  return <ResetForm />;
}
