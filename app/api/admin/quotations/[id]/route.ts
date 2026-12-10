
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "../../../../lib/require-admin";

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

type RouteContext = {
  params: {
    id: string;
  };
};

// GET: Retrieve one complete saved quotation
export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  const auth = await requireAdmin();

  if (!auth.authorized) return auth.response;

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("kbx_quotations")
      .select("*")
      .eq("id", params.id)
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return errorResponse("Quotation not found.", 404);
      }

      throw error;
    }

    return NextResponse.json({
      success: true,
      quotation: data,
    });
  } catch (error) {
    console.error("Quotation fetch error:", error);

    return errorResponse(
      "Unable to retrieve this quotation.",
      500
    );
  }
}

// PATCH: Update an existing quotation
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  const auth = await requireAdmin();

  if (!auth.authorized) return auth.response;

  try {
    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if (body.quotation_data !== undefined) {
      if (
        !body.quotation_data ||
        typeof body.quotation_data !== "object" ||
        Array.isArray(body.quotation_data)
      ) {
        return errorResponse("Invalid quotation data.");
      }

      updates.quotation_data = body.quotation_data;
    }

    const fields = [
      "quotation_number",
      "client_name",
      "client_phone",
      "client_email",
      "project_name",
      "project_type",
      "project_location",
      "status",
    ] as const;

    for (const field of fields) {
      if (body[field] !== undefined) {
        updates[field] =
          typeof body[field] === "string"
            ? body[field].trim()
            : body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return errorResponse("No changes were provided.");
    }

    updates.updated_at = new Date().toISOString();

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("kbx_quotations")
      .update(updates)
      .eq("id", params.id)
      .select()
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return errorResponse("Quotation not found.", 404);
      }

      if (error.code === "23505") {
        return errorResponse(
          "That quotation number is already in use."
        );
      }

      throw error;
    }

    return NextResponse.json({
      success: true,
      quotation: data,
      message: "Quotation updated successfully.",
    });
  } catch (error) {
    console.error("Quotation update error:", error);

    return errorResponse(
      "Unable to update quotation.",
      500
    );
  }
}

// DELETE: Archive a quotation instead of permanently deleting it
export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  const auth = await requireAdmin();

  if (!auth.authorized) return auth.response;

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("kbx_quotations")
      .update({
        status: "Archived",
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.id)
      .select()
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return errorResponse("Quotation not found.", 404);
      }

      throw error;
    }

    return NextResponse.json({
      success: true,
      quotation: data,
      message: "Quotation archived successfully.",
    });
  } catch (error) {
    console.error("Quotation archive error:", error);

    return errorResponse(
      "Unable to archive quotation.",
      500
    );
  }
}
