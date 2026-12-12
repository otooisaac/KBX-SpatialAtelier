import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_EMAIL = (process.env.KBX_ADMIN_EMAIL || "").trim().toLowerCase();

function getAdminDatabase() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase URL and service-role key must be configured.");
  }

  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function authorizeAdmin() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ADMIN_EMAIL) {
    return {
      ok: false as const,
      status: 500,
      error: "Admin authentication environment is not configured.",
    };
  }

  const cookieStore = cookies();

  const authClient = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          /* read-only server context */
        }
      },
    },
  });

  const { data, error } = await authClient.auth.getUser();
  const email = data.user?.email?.trim().toLowerCase() || "";

  if (error || !email || email !== ADMIN_EMAIL) {
    return {
      ok: false as const,
      status: 401,
      error: "You are not authorised to manage quotations.",
    };
  }

  return { ok: true as const, email };
}

function jsonError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Quotation request failed.";
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeAdmin();

    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const db = getAdminDatabase();
    const id = request.nextUrl.searchParams.get("id");

    if (id) {
      const { data, error } = await db
        .from("kbx_quotations")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw new Error(error.message);

      if (!data) {
        return NextResponse.json(
          { success: false, error: "Quotation not found." },
          { status: 404 }
        );
      }

      return NextResponse.json({ success: true, quotation: data });
    }

    const { data, error } = await db
      .from("kbx_quotations")
      .select(
        "id, quotation_number, client_name, project_name, grand_total, current_version, status, updated_at"
      )
      .order("updated_at", { ascending: false });

    if (error) throw new Error(error.message);

    return NextResponse.json({
      success: true,
      quotations: data || [],
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: jsonError(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeAdmin();

    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const quotationNumber = String(body.quotationNumber || "").trim();
    const clientName = String(body.clientName || "").trim();
    const projectName = String(body.projectName || "").trim();
    const payload = body.payload;
    const grandTotal = Number(body.grandTotal || 0);

    if (
      !quotationNumber ||
      !clientName ||
      !projectName ||
      !payload ||
      typeof payload !== "object"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Quotation number, client, project and full estimator data are required.",
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(grandTotal) || grandTotal < 0) {
      return NextResponse.json(
        { success: false, error: "Quotation total is invalid." },
        { status: 400 }
      );
    }

    const db = getAdminDatabase();
    const now = new Date().toISOString();
    const id =
      typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : null;

    const fields = {
      quotation_number: quotationNumber,
      client_name: clientName,
      client_phone: String(body.clientPhone || ""),
      client_email: String(body.clientEmail || ""),
      project_name: projectName,
      project_type: String(body.projectType || ""),
      project_location: String(body.projectLocation || ""),
      grand_total: grandTotal,
      payload,
      updated_at: now,
    };

    let saved: any;
    let versionNumber = 1;

    if (id) {
      const { data: existing, error: existingError } = await db
        .from("kbx_quotations")
        .select("id, current_version")
        .eq("id", id)
        .maybeSingle();

      if (existingError) throw new Error(existingError.message);

      if (!existing) {
        return NextResponse.json(
          {
            success: false,
            error: "The quotation being revised no longer exists.",
          },
          { status: 404 }
        );
      }

      versionNumber = Number(existing.current_version || 1) + 1;

      const { error: versionError } = await db
        .from("kbx_quotation_versions")
        .insert({
          quotation_id: id,
          version_number: versionNumber,
          payload,
          grand_total: grandTotal,
          created_by: auth.email,
          created_at: now,
        });

      if (versionError) throw new Error(versionError.message);

      const { data, error } = await db
        .from("kbx_quotations")
        .update({ ...fields, current_version: versionNumber })
        .eq("id", id)
        .select("*")
        .single();

      if (error) throw new Error(error.message);

      saved = data;
    } else {
      const { data, error } = await db
        .from("kbx_quotations")
        .insert({
          ...fields,
          current_version: 1,
          status: "Draft",
          created_at: now,
        })
        .select("*")
        .single();

      if (error) throw new Error(error.message);

      saved = data;

      const { error: versionError } = await db
        .from("kbx_quotation_versions")
        .insert({
          quotation_id: saved.id,
          version_number: 1,
          payload,
          grand_total: grandTotal,
          created_by: auth.email,
          created_at: now,
        });

      if (versionError) throw new Error(versionError.message);
    }

    return NextResponse.json({
      success: true,
      quotation: saved,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: jsonError(error) },
      { status: 500 }
    );
  }
}