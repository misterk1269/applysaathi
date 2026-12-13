import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

export async function POST() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.DEMO_LOGIN_ENABLED !== "true"
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;

  if (!email || !password) {
    return NextResponse.json(
      { error: "Demo login is not configured." },
      { status: 500 }
    );
  }

  try {
    const supabase = await createClient();

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return NextResponse.json(
        { error: "Demo login failed. Check demo account credentials." },
        { status: 401 }
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to start demo session." },
      { status: 500 }
    );
  }
}