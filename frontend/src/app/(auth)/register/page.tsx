import Link from "next/link";

import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/register-form";

export default function RegisterPage() {
  return (
    <AuthLayout
      title="Hesabini olustur"
      subtitle="Gercek zamanli sohbet ve sesli iletisim topluluguna hemen katil."
    >
      <RegisterForm />
      <p className="mt-4 text-xs text-[var(--text-muted)]">
        Zaten kayitli misin?{" "}
        <Link href="/login" className="text-cyan-300 hover:text-cyan-200">
          Giris yap
        </Link>
      </p>
    </AuthLayout>
  );
}
