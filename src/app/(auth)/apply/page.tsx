import type { Metadata } from "next";
import { ApplyForm } from "./apply-form";

export const metadata: Metadata = { title: "Apply for access" };

export default function ApplyPage() {
  return <ApplyForm />;
}
