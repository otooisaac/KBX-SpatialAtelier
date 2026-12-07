
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "./supabase-server";

type AdminAuthResult =
  | {
      authorized: false;
      response: NextResponse;
    }
  | {
      authorized: true;
      response: null;
      user: User;
    };

export async function requireAdmin(): Promise<AdminAuthResult> {
  const adminEmail = process.env.KBX_ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  if (!adminEmail) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Admin access is not configured.",
        },
        { status: 500 }
      ),
    };
  }

  const supabase = createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (
    error ||
    !user ||
    user.email?.trim().toLowerCase() !== adminEmail
  ) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Unauthorized.",
        },
        { status: 401 }
      ),
    };
  }

  return {
    authorized: true,
    response: null,
    user,
  };
}
