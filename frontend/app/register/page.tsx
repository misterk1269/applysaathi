import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OtpAuthForm } from "@/components/OtpAuthForm";
import { LANG_COOKIE, normalizeLang } from "@/lib/i18n";
import { createClient } from "@/utils/supabase/server";

export default async function RegisterPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  const cookieStore = await cookies();
  const initialLang = normalizeLang(cookieStore.get(LANG_COOKIE)?.value);

  return <OtpAuthForm mode="register" initialLang={initialLang} />;
}
