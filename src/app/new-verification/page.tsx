import type { Metadata } from "next";
import { NewVerificationForm } from "@/components/auth/new-verification-form";

export const metadata: Metadata = { title: "Confirmar email — Presença", robots: { index: false } };

export default function NewVerificationPage() {
  return <NewVerificationForm />;
}
