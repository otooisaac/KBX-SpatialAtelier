
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "../../../lib/require-admin";

export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase server configuration is missing.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status }
  );
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned || null;
}

// GET: Retrieve and search saved quotations
export async function GET(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);

    const search = (searchParams.get("q") || "").trim();
    const requestedLimit = Number(searchParams.get("limit")) || 50;
    const limit = Math.min(Math.max(requestedLimit, 1), 100);

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("kbx_quotations")
      .select(
        "id, quotation_number, client_name, client_phone, client_email, project_name, project_type, project_location, status, created_at, updated_at"
      )
      .order("updated_at", { ascending: false })
      .limit(limit);

    if (search) {
      const safeSearch = search.replace(/[,%()]/g, " ").trim();

      if (safeSearch) {
        query = query.or(
          `client_name.ilike.%${safeSearch}%,project_name.ilike.%${safeSearch}%,quotation_number.ilike.%${safeSearch}%`
        );
      }
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      quotations: data || [],
    });
  } catch (error) {
    console.error("Quotation retrieval error:", error);

    return errorResponse(
      "Unable to retrieve saved quotations.",
      500
    );
  }
}

// POST: Save a new quotation
export async function POST(request: Request) {
  const auth = await requireAdmin();

  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse("Invalid quotation request.");
    }

    const quotationData = body.quotation_data;

    if (
      !quotationData ||
      typeof quotationData !== "object" ||
      Array.isArray(quotationData)
    ) {
      return errorResponse("Valid quotation data is required.");
    }

    const quotationNumber =
      cleanString(body.quotation_number) ||
      cleanString(quotationData.quotationNumber);

    const clientName =
      cleanString(body.client_name) ||
      cleanString(quotationData.clientName);

    if (!quotationNumber || !clientName) {
      return errorResponse(
        "Quotation number and client name are required."
      );
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("kbx_quotations")
      .insert({
        quotation_number: quotationNumber,
        client_name: clientName,
        client_phone:
          cleanString(body.client_phone) ||
          cleanString(quotationData.clientPhone),
        client_email:
          cleanString(body.client_email) ||
          cleanString(quotationData.clientEmail),
        project_name:
          cleanString(body.project_name) ||
          cleanString(quotationData.projectName),
        project_type:
          cleanString(body.project_type) ||
          cleanString(quotationData.projectType),
        project_location:
          cleanString(body.project_location) ||
          cleanString(quotationData.projectLocation),
        status: cleanString(body.status) || "Draft",
        quotation_data: quotationData,
        created_by: auth.user.id,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return errorResponse(
          "This quotation number already exists. Use a unique quotation number."
        );
      }

      throw error;
    }

    return NextResponse.json(
      {
        success: true,
        quotation: data,
        message: "Quotation saved successfully.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Quotation save error:", error);

    return errorResponse(
      "Unable to save quotation.",
      500
    );
  }
}
